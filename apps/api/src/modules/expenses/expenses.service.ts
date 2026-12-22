import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ExpenseCategory, PaymentMethod, PaymentStatus, Prisma, UserRole } from '../../generated/prisma/client.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type ListInput = {
  page: number;
  limit: number;
  search?: string;
  category?: ExpenseCategory;
  method?: PaymentMethod;
  branchId?: string;
  from?: string;
  to?: string;
};

type ExpenseInput = {
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency?: string;
  expenseDate: string;
  method?: PaymentMethod;
  reference?: string;
  notes?: string;
  branchId?: string;
};

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  private isAdmin(user: AuthenticatedUser) {
    return user.role === UserRole.ADMIN;
  }

  private assertManager(user: AuthenticatedUser) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Manager access required');
    }
  }

  private scopedBranchIds(user: AuthenticatedUser, requested?: string) {
    if (this.isAdmin(user)) return requested ? [requested] : undefined;
    const allowed = user.branchIds ?? [];
    if (requested) {
      if (!allowed.includes(requested)) throw new ForbiddenException('You cannot access this branch');
      return [requested];
    }
    return allowed.length ? allowed : [];
  }

  private where(user: AuthenticatedUser, query: ListInput): Prisma.ExpenseWhereInput {
    const branchIds = this.scopedBranchIds(user, query.branchId);
    const search = query.search?.trim();
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    return {
      ...(branchIds ? { branchId: { in: branchIds } } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.method ? { method: query.method } : {}),
      ...(from || to
        ? {
            expenseDate: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { reference: { contains: search, mode: 'insensitive' } },
              { notes: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  async create(user: AuthenticatedUser, input: ExpenseInput) {
    this.assertManager(user);
    const branchId = input.branchId ?? (!this.isAdmin(user) ? user.branchIds?.[0] : undefined);
    if (branchId && !this.isAdmin(user) && !(user.branchIds ?? []).includes(branchId)) {
      throw new ForbiddenException('You cannot access this branch');
    }
    if (branchId) {
      const branch = await this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } });
      if (!branch) throw new NotFoundException('Branch not found');
    }
    return this.prisma.expense.create({
      data: {
        title: input.title.trim(),
        category: input.category,
        amount: new Prisma.Decimal(input.amount),
        currency: (input.currency || 'ETB').trim().toUpperCase(),
        expenseDate: new Date(input.expenseDate),
        method: input.method ?? null,
        reference: input.reference?.trim() || null,
        notes: input.notes?.trim() || null,
        branchId: branchId ?? null,
        createdById: user.id,
      },
      include: { branch: { select: { id: true, name: true, code: true } } },
    });
  }

  async findAll(user: AuthenticatedUser, query: ListInput) {
    this.assertManager(user);
    const where = this.where(user, query);
    const [items, total, aggregate] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        include: { branch: { select: { id: true, name: true, code: true } } },
        orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.expense.count({ where }),
      this.prisma.expense.aggregate({ where, _sum: { amount: true } }),
    ]);

    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.max(Math.ceil(total / query.limit), 1),
        totalAmount: Number(aggregate._sum.amount ?? 0),
      },
    };
  }

  async summary(user: AuthenticatedUser, query: Omit<ListInput, 'page' | 'limit'>) {
    this.assertManager(user);
    const where = this.where(user, { ...query, page: 1, limit: 1 });
    const [expenseAgg, byCategory, revenueAgg] = await Promise.all([
      this.prisma.expense.aggregate({ where, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.expense.groupBy({ by: ['category'], where, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.payment.aggregate({
        where: {
          status: PaymentStatus.COMPLETED,
          ...(query.from || query.to
            ? {
                paidAt: {
                  ...(query.from ? { gte: new Date(query.from) } : {}),
                  ...(query.to ? { lte: new Date(query.to) } : {}),
                },
              }
            : {}),
          ...(() => {
            const branchIds = this.scopedBranchIds(user, query.branchId);
            return branchIds ? { order: { branchId: { in: branchIds } } } : {};
          })(),
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);

    const totalExpenses = Number(expenseAgg._sum.amount ?? 0);
    const totalRevenue = Number(revenueAgg._sum.amount ?? 0);
    return {
      totalExpenses,
      expenseCount: expenseAgg._count._all,
      totalRevenue,
      completedPayments: revenueAgg._count._all,
      netProfit: totalRevenue - totalExpenses,
      byCategory: byCategory
        .map((row) => ({
          category: row.category,
          amount: Number(row._sum.amount ?? 0),
          count: row._count._all,
        }))
        .sort((a, b) => b.amount - a.amount),
    };
  }

  async update(user: AuthenticatedUser, id: string, input: Partial<ExpenseInput>) {
    this.assertManager(user);
    const existing = await this.prisma.expense.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense not found');
    const allowed = this.scopedBranchIds(user, existing.branchId ?? undefined);
    if (allowed && existing.branchId && !allowed.includes(existing.branchId)) {
      throw new ForbiddenException('You cannot access this expense');
    }
    if (!this.isAdmin(user) && !existing.branchId) throw new ForbiddenException('You cannot access this expense');

    let branchId = input.branchId;
    if (branchId) {
      if (!this.isAdmin(user) && !(user.branchIds ?? []).includes(branchId)) {
        throw new ForbiddenException('You cannot access this branch');
      }
      const branch = await this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } });
      if (!branch) throw new NotFoundException('Branch not found');
    }

    return this.prisma.expense.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.amount !== undefined ? { amount: new Prisma.Decimal(input.amount) } : {}),
        ...(input.currency !== undefined ? { currency: input.currency.trim().toUpperCase() } : {}),
        ...(input.expenseDate !== undefined ? { expenseDate: new Date(input.expenseDate) } : {}),
        ...(input.method !== undefined ? { method: input.method } : {}),
        ...(input.reference !== undefined ? { reference: input.reference?.trim() || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        ...(input.branchId !== undefined ? { branchId: branchId || null } : {}),
      },
      include: { branch: { select: { id: true, name: true, code: true } } },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    this.assertManager(user);
    const existing = await this.prisma.expense.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense not found');
    const allowed = this.scopedBranchIds(user, existing.branchId ?? undefined);
    if (allowed && existing.branchId && !allowed.includes(existing.branchId)) {
      throw new ForbiddenException('You cannot access this expense');
    }
    if (!this.isAdmin(user) && !existing.branchId) throw new ForbiddenException('You cannot access this expense');
    await this.prisma.expense.delete({ where: { id } });
    return { deleted: true };
  }
}
