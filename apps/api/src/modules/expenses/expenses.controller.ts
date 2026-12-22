import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseInterceptors } from '@nestjs/common';
import { CacheTTL } from '@nestjs/cache-manager';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Roles } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { ExpenseCategory, PaymentMethod, UserRole } from '../../generated/prisma/client.js';
import { paginationSchema } from '../../common/pagination.js';
import { ScopedHttpCacheInterceptor } from '../../common/cache/scoped-http-cache.interceptor.js';
import { ExpensesService } from './expenses.service.js';

const listSchema = paginationSchema.extend({
  search: z.string().trim().max(120).optional(),
  category: z.nativeEnum(ExpenseCategory).optional(),
  method: z.nativeEnum(PaymentMethod).optional(),
  branchId: z.string().trim().min(1).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
});

const summarySchema = z.object({
  category: z.nativeEnum(ExpenseCategory).optional(),
  method: z.nativeEnum(PaymentMethod).optional(),
  branchId: z.string().trim().min(1).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  search: z.string().trim().max(120).optional(),
});

const createSchema = z.object({
  title: z.string().trim().min(2).max(160),
  category: z.nativeEnum(ExpenseCategory).default(ExpenseCategory.OTHER),
  amount: z.number().positive().max(1_000_000_000),
  currency: z.string().trim().min(2).max(10).optional(),
  expenseDate: z.iso.datetime(),
  method: z.nativeEnum(PaymentMethod).optional(),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
  branchId: z.string().trim().min(1).optional(),
});

const updateSchema = createSchema.partial().refine((value) => Object.keys(value).length > 0, {
  message: 'At least one field is required',
});

@ApiTags('Expenses')
@Controller('expenses')
@Roles(UserRole.MANAGER, UserRole.ADMIN)
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Post()
  @ApiOperation({ summary: 'Create an expense record' })
  create(@CurrentUser() user: AuthenticatedUser, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.expensesService.create(user, body);
  }

  @Get()
  @UseInterceptors(ScopedHttpCacheInterceptor)
  @CacheTTL(15_000)
  @ApiOperation({ summary: 'List expenses with pagination, search and filters' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query({ schema: listSchema }) query: z.infer<typeof listSchema>) {
    return this.expensesService.findAll(user, query);
  }

  @Get('summary')
  @UseInterceptors(ScopedHttpCacheInterceptor)
  @CacheTTL(15_000)
  @ApiOperation({ summary: 'Get expense/revenue summary and net profit' })
  summary(@CurrentUser() user: AuthenticatedUser, @Query({ schema: summarySchema }) query: z.infer<typeof summarySchema>) {
    return this.expensesService.summary(user, query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an expense record' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>,
  ) {
    return this.expensesService.update(user, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an expense record' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.expensesService.remove(user, id);
  }
}
