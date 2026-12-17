import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseInterceptors } from '@nestjs/common';
import { CacheTTL } from '@nestjs/cache-manager';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Roles } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { Throttle } from '../../common/throttler/simple-throttler.guard.js';
import { UserRole, UserStatus } from '../../generated/prisma/client.js';
import { paginationSchema } from '../../common/pagination.js';
import { ScopedHttpCacheInterceptor } from '../../common/cache/scoped-http-cache.interceptor.js';
import { CustomersService } from './customers.service.js';

const strongPasswordSchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[0-9]/, 'Password must include a number');

const profileSchema = z.object({
  firstName: z.string().trim().min(2).max(80).optional(),
  lastName: z.string().trim().max(80).nullish(),
  phone: z.string().trim().min(9).max(20).nullish(),
  notes: z.string().trim().max(1000).nullish(),
  dateOfBirth: z.iso.date().nullish(),
});

const customerListSchema = paginationSchema.extend({
  search: z.string().trim().optional(),
  status: z.nativeEnum(UserStatus).optional(),
});

const customerCreateSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().max(80).nullish(),
  email: z.email().max(180),
  phone: z.string().trim().min(9).max(20).nullish(),
  password: strongPasswordSchema,
  notes: z.string().trim().max(1000).nullish(),
  dateOfBirth: z.iso.date().nullish(),
});

const customerUpdateSchema = z.object({
  firstName: z.string().trim().min(2).max(80).optional(),
  lastName: z.string().trim().max(80).nullish(),
  phone: z.string().trim().min(9).max(20).nullish(),
  status: z.nativeEnum(UserStatus).optional(),
  notes: z.string().trim().max(1000).nullish(),
  dateOfBirth: z.iso.date().nullish(),
});

const customerPasswordSchema = z.object({
  password: strongPasswordSchema,
});

const customerNotifySchema = z.object({
  title: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(1000),
});

@ApiTags('Customers')
@Roles(UserRole.CUSTOMER, UserRole.ADMIN)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  @UseInterceptors(ScopedHttpCacheInterceptor)
  @CacheTTL(15_000)
  @ApiOperation({ summary: 'List customers with lifetime value and active orders' })
  findAll(@Query({ schema: customerListSchema }) query: z.infer<typeof customerListSchema>) {
    return this.customersService.findAll(query);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Create a customer account' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: customerCreateSchema })
    body: z.infer<typeof customerCreateSchema>,
  ) {
    return this.customersService.create(body, user.id);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get the current customer profile' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.customersService.me(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update permitted customer profile fields' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: profileSchema }) body: z.infer<typeof profileSchema>,
  ) {
    return this.customersService.update(user.id, body);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a customer account as an administrator' })
  updateByAdmin(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: customerUpdateSchema })
    body: z.infer<typeof customerUpdateSchema>,
  ) {
    return this.customersService.updateByAdmin(id, body, user.id);
  }

  @Post(':id/reset-password')
  @Roles(UserRole.ADMIN)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Reset a customer password and revoke their sessions' })
  resetPassword(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: customerPasswordSchema })
    body: z.infer<typeof customerPasswordSchema>,
  ) {
    return this.customersService.resetPassword(id, body.password, user.id);
  }

  @Post(':id/notify')
  @Roles(UserRole.ADMIN)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send a notification to a customer' })
  notify(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: customerNotifySchema })
    body: z.infer<typeof customerNotifySchema>,
  ) {
    return this.customersService.notify(id, body, user.id);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Delete a customer account with no order history' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customersService.remove(id, user.id);
  }
}
