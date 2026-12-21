import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, Roles } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { PromotionMediaType, UserRole } from '../../generated/prisma/client.js';
import { PromotionsService } from './promotions.service.js';

const createSchema = z.object({
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(240).optional(),
  mediaType: z.nativeEnum(PromotionMediaType),
  mediaAssetId: z.string().trim().min(1),
  linkUrl: z.string().trim().url().max(500).optional().or(z.literal('')),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

const updateSchema = createSchema.partial();

@ApiTags('Promotions')
@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  private baseUrl(req: Request) {
    const proto = (req.headers['x-forwarded-proto'] as string) ?? req.protocol;
    const host = req.get('host');
    return `${proto}://${host}`;
  }

  @Public()
  @Get('active')
  @ApiOperation({ summary: 'List active promotions for the mobile home carousel' })
  listActive(@Req() req: Request) {
    return this.promotionsService.listActive(this.baseUrl(req));
  }

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'List all promotions (admin)' })
  listAll(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.promotionsService.listAll(user, this.baseUrl(req));
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Create a promotion (admin)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createSchema }) body: z.infer<typeof createSchema>,
    @Req() req: Request,
  ) {
    return this.promotionsService.create(user, body, this.baseUrl(req));
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a promotion (admin)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>,
    @Req() req: Request,
  ) {
    return this.promotionsService.update(user, id, body, this.baseUrl(req));
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Delete a promotion (admin)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.promotionsService.remove(user, id);
  }
}
