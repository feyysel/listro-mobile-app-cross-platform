import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { UserRole } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type UploadMode = 's3' | 'local';

@Injectable()
export class UploadsService {
  private readonly localRoot = path.join(process.cwd(), 'uploads-data');

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private s3Config() {
    const endpoint = this.configService.get<string>('S3_ENDPOINT')?.trim();
    const accessKey = this.configService.get<string>('S3_ACCESS_KEY')?.trim();
    const secretKey = this.configService.get<string>('S3_SECRET_KEY')?.trim();
    const bucket = this.configService.get<string>('S3_BUCKET')?.trim() || 'listro-local';
    const region = this.configService.get<string>('S3_REGION')?.trim() || 'us-east-1';
    const forcePathStyle =
      this.configService.get<string>('S3_FORCE_PATH_STYLE')?.trim()?.toLowerCase() === 'true';
    if (!endpoint || !accessKey || !secretKey) return null;
    return { endpoint, accessKey, secretKey, bucket, region, forcePathStyle };
  }

  private mode(): UploadMode {
    return this.s3Config() ? 's3' : 'local';
  }

  private client() {
    const config = this.s3Config();
    if (!config) {
      throw new ServiceUnavailableException(
        'Object storage is not configured. Set S3_ENDPOINT, S3_ACCESS_KEY and S3_SECRET_KEY.',
      );
    }
    return new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
    });
  }

  private signSecret() {
    return this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  private makeToken(assetId: string, action: 'upload' | 'read', expiresAt: number) {
    const nonce = randomBytes(8).toString('hex');
    const payload = `${assetId}.${action}.${expiresAt}.${nonce}`;
    const sig = createHmac('sha256', this.signSecret()).update(payload).digest('hex');
    return `${payload}.${sig}`;
  }

  private verifyToken(token: string, assetId: string, action: 'upload' | 'read') {
    const parts = token.split('.');
    if (parts.length !== 5) throw new ForbiddenException('Invalid upload token');
    const [tokenAssetId, tokenAction, expiresRaw, nonce, sig] = parts;
    if (tokenAssetId !== assetId || tokenAction !== action) {
      throw new ForbiddenException('Invalid upload token');
    }
    const expiresAt = Number(expiresRaw);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      throw new ForbiddenException('Upload link has expired');
    }
    const payload = `${tokenAssetId}.${tokenAction}.${expiresRaw}.${nonce}`;
    const expected = createHmac('sha256', this.signSecret()).update(payload).digest('hex');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Invalid upload token');
    }
  }

  private localPath(objectKey: string) {
    const normalized = path.normalize(objectKey).replace(/^([.][.][/\\])+/, '');
    return path.join(this.localRoot, normalized);
  }

  private localUrl(baseUrl: string, assetId: string, action: 'upload' | 'read', expiresIn: number) {
    const expiresAt = Date.now() + expiresIn * 1000;
    const token = this.makeToken(assetId, action, expiresAt);
    const base = baseUrl.replace(/\/$/, '');
    return `${base}/api/v1/uploads/${assetId}/content?token=${encodeURIComponent(token)}`;
  }

  async signUpload(
    user: AuthenticatedUser,
    input: {
      fileName: string;
      contentType: string;
      sizeBytes: number;
      entityType?: string | null;
      entityId?: string | null;
    },
    baseUrl: string,
  ) {
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `users/${user.id}/${randomUUID()}-${safeName}`;
    const mode = this.mode();
    const bucket = this.s3Config()?.bucket ?? 'local';

    if (mode === 'local' && this.configService.get<string>('NODE_ENV') === 'production') {
      throw new ServiceUnavailableException(
        'Object storage is not configured. Set S3_ENDPOINT, S3_ACCESS_KEY and S3_SECRET_KEY for production uploads.',
      );
    }

    const asset = await this.prisma.fileAsset.create({
      data: {
        objectKey,
        bucket,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        ownerUserId: user.id,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        originalFileName: input.fileName,
      },
    });

    if (mode === 'local') {
      return {
        assetId: asset.id,
        objectKey,
        uploadUrl: this.localUrl(baseUrl, asset.id, 'upload', 900),
        expiresIn: 900,
        mode,
      };
    }

    const url = await getSignedUrl(
      this.client(),
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        ContentType: input.contentType,
      }),
      { expiresIn: 900 },
    );
    return { assetId: asset.id, objectKey, uploadUrl: url, expiresIn: 900, mode };
  }

  async signedUrlForAsset(asset: { id: string; bucket: string; objectKey: string; contentType: string }, baseUrl: string) {
    if (asset.bucket === 'local' || this.mode() === 'local') {
      return {
        url: this.localUrl(baseUrl, asset.id, 'read', 3600),
        expiresIn: 3600,
        contentType: asset.contentType,
      };
    }

    const url = await getSignedUrl(
      this.client(),
      new GetObjectCommand({ Bucket: asset.bucket, Key: asset.objectKey }),
      { expiresIn: 3600 },
    );
    return { url, expiresIn: 3600, contentType: asset.contentType };
  }

  async signedUrl(user: AuthenticatedUser, id: string, baseUrl: string) {
    const asset = await this.prisma.fileAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('File asset not found');
    if (
      asset.ownerUserId !== user.id &&
      ![UserRole.MANAGER, UserRole.ADMIN, UserRole.OPERATOR].some((value) => value === user.role)
    ) {
      throw new ForbiddenException('You cannot access this file');
    }
    return this.signedUrlForAsset(asset, baseUrl);
  }

  async writeLocalContent(assetId: string, token: string, body: Buffer, contentType?: string) {
    this.verifyToken(token, assetId, 'upload');
    const asset = await this.prisma.fileAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('File asset not found');
    if (asset.bucket !== 'local') throw new BadRequestException('Upload target is not local storage');
    if (contentType && !contentType.startsWith(asset.contentType)) {
      throw new BadRequestException('Uploaded content type does not match the signed asset');
    }
    if (body.length !== asset.sizeBytes) {
      throw new BadRequestException('Uploaded size does not match the signed asset');
    }
    const filePath = this.localPath(asset.objectKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, body);
    return { ok: true };
  }

  async readLocalContent(assetId: string, token: string) {
    this.verifyToken(token, assetId, 'read');
    const asset = await this.prisma.fileAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('File asset not found');
    if (asset.bucket !== 'local') throw new BadRequestException('File is not stored locally');
    const filePath = this.localPath(asset.objectKey);
    const body = await readFile(filePath);
    return { body, contentType: asset.contentType, fileName: asset.originalFileName ?? 'receipt' };
  }
}
