import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CurrentUser, Public } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { Throttle } from '../../common/throttler/simple-throttler.guard.js';
import { UploadsService } from './uploads.service.js';

const signSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  contentType: z.string().trim().regex(/^(image\/(jpeg|png|webp)|video\/(mp4|webm|quicktime))$/),
  sizeBytes: z.number().int().positive().max(30 * 1024 * 1024),
  entityType: z.string().trim().max(80).nullish(),
  entityId: z.string().trim().max(100).nullish(),
});

@ApiTags('File uploads')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  private baseUrl(req: Request) {
    const proto = (req.headers['x-forwarded-proto'] as string) ?? req.protocol;
    const host = req.get('host');
    return `${proto}://${host}`;
  }

  @Post('sign')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create private object-storage metadata and a short-lived upload URL' })
  sign(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: signSchema }) body: z.infer<typeof signSchema>,
    @Req() req: Request,
  ) {
    return this.uploadsService.signUpload(user, body, this.baseUrl(req));
  }

  @Get(':id/url')
  @ApiOperation({ summary: 'Get a short-lived signed URL for an authorized file' })
  signedUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.uploadsService.signedUrl(user, id, this.baseUrl(req));
  }

  @Public()
  @Put(':id/content')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Upload file content using a signed local upload URL' })
  async uploadContent(
    @Param('id') id: string,
    @Query('token') token: string,
    @Req() req: Request,
  ) {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
    if (!body.length) throw new BadRequestException('Upload body is required');
    const contentType = req.headers['content-type'];
    return this.uploadsService.writeLocalContent(id, token ?? '', body, contentType);
  }

  @Public()
  @Get(':id/content')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Header('Cache-Control', 'private, max-age=300')
  @ApiOperation({ summary: 'Read file content using a signed local URL' })
  async readContent(
    @Param('id') id: string,
    @Query('token') token: string,
    @Res() res: Response,
  ) {
    const file = await this.uploadsService.readLocalContent(id, token ?? '');
    res.setHeader('Content-Type', file.contentType);
    res.send(file.body);
  }
}
