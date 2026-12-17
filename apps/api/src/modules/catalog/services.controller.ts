import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseInterceptors } from '@nestjs/common';
import { CacheTTL } from '@nestjs/cache-manager';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Roles } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { UserRole } from '../../generated/prisma/client.js';
import { ScopedHttpCacheInterceptor } from '../../common/cache/scoped-http-cache.interceptor.js';
import { paginationSchema } from '../../common/pagination.js';
import { ServicesService } from './services.service.js';

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullish(),
  isActive: z.boolean().optional(),
  estimatedDurationMinutes: z.number().int().positive().max(10080).nullish(),
  price: z.number().positive().max(1000000),
  branchId: z.string().min(1).optional(),
});

const updateSchema = createSchema.partial();
const listSchema = paginationSchema.extend({
  includeInactive: z.coerce.boolean().default(false),
  branchId: z.string().optional(),
  search: z.string().trim().max(120).optional(),
});

@ApiTags('Services')
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  @UseInterceptors(ScopedHttpCacheInterceptor)
  @CacheTTL(30_000)
  @ApiOperation({ summary: 'Browse available cleaning services and prices' })
  findAll(
    @Query({ schema: listSchema }) query: z.infer<typeof listSchema>,
  ) {
    return this.servicesService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one cleaning service' })
  findOne(@Param('id') id: string) {
    return this.servicesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.MANAGER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Create a cleaning service' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: createSchema }) body: z.infer<typeof createSchema>,
  ) {
    return this.servicesService.create(body, user.id);
  }

  @Patch(':id')
  @Roles(UserRole.MANAGER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a cleaning service, price, or availability' })
  update(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: updateSchema }) body: Partial<z.infer<typeof createSchema>>,
  ) {
    return this.servicesService.update(id, body, user.id);
  }

  @Delete(':id')
  @Roles(UserRole.MANAGER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Remove a cleaning service from the customer catalog' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.servicesService.deactivate(id, user.id);
  }
}
