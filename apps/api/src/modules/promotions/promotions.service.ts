import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PromotionMediaType, UserRole } from '../../generated/prisma/client.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UploadsService } from '../uploads/uploads.service.js';

@Injectable()
export class PromotionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploadsService: UploadsService,
  ) {}

  private assertAdmin(user: AuthenticatedUser) {
    if (user.role !== UserRole.ADMIN) throw new ForbiddenException('Admin access required');
  }

  private async withMediaUrl<T extends { mediaAssetId: string }>(item: T, baseUrl: string) {
    const asset = await this.prisma.fileAsset.findUnique({ where: { id: item.mediaAssetId } });
    let mediaUrl: string | null = null;
    if (asset) {
      // use signed read URL; promotions are public to authenticated app users
      const signed = await this.uploadsService.signedUrlForAsset(asset, baseUrl);
      mediaUrl = signed.url;
    }
    return { ...item, mediaUrl };
  }

  async listActive(baseUrl: string) {
    const items = await this.prisma.promotion.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: 4,
    });
    return Promise.all(items.map((item) => this.withMediaUrl(item, baseUrl)));
  }

  async listAll(user: AuthenticatedUser, baseUrl: string) {
    this.assertAdmin(user);
    const items = await this.prisma.promotion.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    return Promise.all(items.map((item) => this.withMediaUrl(item, baseUrl)));
  }

  async create(
    user: AuthenticatedUser,
    input: { title?: string; subtitle?: string; mediaType: PromotionMediaType; mediaAssetId: string; linkUrl?: string; isActive?: boolean; sortOrder?: number },
    baseUrl: string,
  ) {
    this.assertAdmin(user);
    if (input.isActive ?? true) {
      const activeCount = await this.prisma.promotion.count({ where: { isActive: true } });
      if (activeCount >= 4) throw new BadRequestException('You can have at most 4 active promotions');
    }
    const asset = await this.prisma.fileAsset.findUnique({ where: { id: input.mediaAssetId } });
    if (!asset) throw new NotFoundException('Media asset not found');
    const isVideo = asset.contentType.startsWith('video/');
    const isImage = asset.contentType.startsWith('image/');
    if (input.mediaType === PromotionMediaType.VIDEO && !isVideo) throw new BadRequestException('Selected media is not a video');
    if (input.mediaType === PromotionMediaType.IMAGE && !isImage) throw new BadRequestException('Selected media is not an image');
    const item = await this.prisma.promotion.create({
      data: {
        title: input.title?.trim() || null,
        subtitle: input.subtitle?.trim() || null,
        mediaType: input.mediaType,
        mediaAssetId: input.mediaAssetId,
        linkUrl: input.linkUrl?.trim() || null,
        isActive: input.isActive ?? true,
        sortOrder: input.sortOrder ?? 0,
        createdById: user.id,
      },
    });
    return this.withMediaUrl(item, baseUrl);
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    input: { title?: string | null; subtitle?: string | null; mediaType?: PromotionMediaType; mediaAssetId?: string; linkUrl?: string | null; isActive?: boolean; sortOrder?: number },
    baseUrl: string,
  ) {
    this.assertAdmin(user);
    const existing = await this.prisma.promotion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promotion not found');
    const nextActive = input.isActive ?? existing.isActive;
    if (nextActive && !existing.isActive) {
      const activeCount = await this.prisma.promotion.count({ where: { isActive: true } });
      if (activeCount >= 4) throw new BadRequestException('You can have at most 4 active promotions');
    }
    if (input.mediaAssetId) {
      const asset = await this.prisma.fileAsset.findUnique({ where: { id: input.mediaAssetId } });
      if (!asset) throw new NotFoundException('Media asset not found');
      const mediaType = input.mediaType ?? existing.mediaType;
      const isVideo = asset.contentType.startsWith('video/');
      const isImage = asset.contentType.startsWith('image/');
      if (mediaType === PromotionMediaType.VIDEO && !isVideo) throw new BadRequestException('Selected media is not a video');
      if (mediaType === PromotionMediaType.IMAGE && !isImage) throw new BadRequestException('Selected media is not an image');
    }
    const item = await this.prisma.promotion.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title?.trim() || null } : {}),
        ...(input.subtitle !== undefined ? { subtitle: input.subtitle?.trim() || null } : {}),
        ...(input.mediaType !== undefined ? { mediaType: input.mediaType } : {}),
        ...(input.mediaAssetId !== undefined ? { mediaAssetId: input.mediaAssetId } : {}),
        ...(input.linkUrl !== undefined ? { linkUrl: input.linkUrl?.trim() || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
    return this.withMediaUrl(item, baseUrl);
  }

  async remove(user: AuthenticatedUser, id: string) {
    this.assertAdmin(user);
    const existing = await this.prisma.promotion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promotion not found');
    await this.prisma.promotion.delete({ where: { id } });
    return { deleted: true };
  }
}
