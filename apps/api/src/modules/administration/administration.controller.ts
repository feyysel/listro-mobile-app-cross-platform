import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { CacheTTL } from '@nestjs/cache-manager';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Public, Roles } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { Throttle } from '../../common/throttler/simple-throttler.guard.js';
import { EmployeeStatus, UserRole, UserStatus } from '../../generated/prisma/client.js';
import { paginationSchema } from '../../common/pagination.js';
import { ScopedHttpCacheInterceptor } from '../../common/cache/scoped-http-cache.interceptor.js';
import { BranchesService } from './branches.service.js';
import { EmployeesService } from './employees.service.js';

const strongPasswordSchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[0-9]/, 'Password must include a number');

const branchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40),
  address: z.string().trim().min(3).max(240),
  city: z.string().trim().min(2).max(80),
  subCity: z.string().trim().max(80).nullish(),
  woreda: z.string().trim().max(80).nullish(),
  phone: z.string().trim().max(30).nullish(),
  email: z.email().max(180).nullish(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  latitude: z.number().min(-90).max(90).nullish(),
  longitude: z.number().min(-180).max(180).nullish(),
});

const availableBranchSchema = z.object({
  addressId: z.string().min(1).optional(),
});

@ApiTags('Branches')
@Roles(UserRole.MANAGER, UserRole.ADMIN)
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Get()
  @UseInterceptors(ScopedHttpCacheInterceptor)
  @CacheTTL(30_000)
  findAll(@Query({ schema: paginationSchema }) query: z.infer<typeof paginationSchema>) {
    return this.branchesService.findAll(query);
  }

  @Get('public')
  @Public()
  @UseInterceptors(ScopedHttpCacheInterceptor)
  @CacheTTL(60_000)
  @ApiOperation({ summary: 'List active branches during customer registration' })
  findPublic() {
    return this.branchesService.findPublic();
  }

  @Get('available')
  @Roles(
    UserRole.CUSTOMER,
    UserRole.MANAGER,
    UserRole.ADMIN,
    UserRole.DELIVERY,
    UserRole.OPERATOR,
  )
  @ApiOperation({ summary: 'List active branches for choosing the nearest cleaning center' })
  findAvailable(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: availableBranchSchema })
    query: z.infer<typeof availableBranchSchema>,
  ) {
    return this.branchesService.findAvailable(user, query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.branchesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: branchSchema }) body: z.infer<typeof branchSchema>,
  ) {
    return this.branchesService.create(body, user.id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: branchSchema.partial() }) body: Partial<z.infer<typeof branchSchema>>,
  ) {
    return this.branchesService.update(id, body, user.id);
  }
}

const employeeSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().max(80).nullish(),
  email: z.email().max(180),
  phone: z.string().trim().min(9).max(20).nullish(),
  password: strongPasswordSchema,
  role: z.enum(['DELIVERY', 'OPERATOR', 'MANAGER', 'ADMIN']),
  employeeCode: z.string().trim().min(2).max(40),
  branchIds: z.array(z.string()).optional(),
  notes: z.string().trim().max(1000).nullish(),
});

const employeeUpdateSchema = z.object({
  status: z.nativeEnum(EmployeeStatus).optional(),
  userStatus: z.nativeEnum(UserStatus).optional(),
  role: z.nativeEnum(UserRole).optional(),
  branchIds: z.array(z.string()).optional(),
  notes: z.string().trim().max(1000).nullish(),
});

const employeePasswordSchema = z.object({
  password: strongPasswordSchema,
});

const employeeListSchema = paginationSchema.extend({
  role: z.nativeEnum(UserRole).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  search: z.string().trim().optional(),
  branchId: z.string().optional(),
});

@ApiTags('Employees')
@Roles(UserRole.MANAGER, UserRole.ADMIN)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @UseInterceptors(ScopedHttpCacheInterceptor)
  @CacheTTL(15_000)
  @ApiOperation({ summary: 'Search employees with pagination and filters' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: employeeListSchema })
    query: z.infer<typeof employeeListSchema>,
  ) {
    return this.employeesService.findAll(query, user);
  }

  @Post()
  @Roles(UserRole.MANAGER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Create an employee account' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: employeeSchema }) body: z.infer<typeof employeeSchema>,
  ) {
    return this.employeesService.create(body, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update employee status, role, or branch scope' })
  update(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: employeeUpdateSchema })
    body: z.infer<typeof employeeUpdateSchema>,
  ) {
    return this.employeesService.update(id, body, user);
  }

  @Post(':id/reset-password')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Reset an employee password' })
  resetPassword(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: employeePasswordSchema }) body: z.infer<typeof employeePasswordSchema>,
  ) {
    return this.employeesService.resetPassword(id, body.password, user);
  }
}
