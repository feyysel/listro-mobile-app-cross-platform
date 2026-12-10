import { Injectable } from '@nestjs/common';
import {
  DeliveryStatus,
  OrderStatus,
  PaymentStatus,
  UserRole,
  WashingStatus,
} from '../../generated/prisma/client.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private whereFor(user: AuthenticatedUser) {
    if (user.branchIds?.length) return { branchId: { in: user.branchIds } };
    return {};
  }

  private branchFilter(user: AuthenticatedUser) {
    if (user.role !== UserRole.ADMIN && user.branchIds?.length) {
      return { id: { in: user.branchIds } };
    }
    return {};
  }

  async dashboard(user: AuthenticatedUser) {
    const where = this.whereFor(user);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    if (user.role === UserRole.OPERATOR) {
      const tasks = await this.prisma.washingTask.findMany({
        where: { operatorId: user.employeeId ?? '' },
        select: {
          status: true,
          createdAt: true,
          order: { select: { status: true, placedAt: true } },
        },
      });
      const orderCounts: Record<string, number> = {};
      const washingCounts: Record<string, number> = {};
      let todayOrders = 0;
      let overdueTasks = 0;
      const cutoff = Date.now() - 48 * 60 * 60 * 1000;

      for (const task of tasks) {
        washingCounts[task.status] = (washingCounts[task.status] ?? 0) + 1;
        orderCounts[task.order.status] = (orderCounts[task.order.status] ?? 0) + 1;
        if (task.order.placedAt >= todayStart) todayOrders += 1;
        if (task.status !== WashingStatus.COMPLETED && task.createdAt.getTime() < cutoff) {
          overdueTasks += 1;
        }
      }

      return {
        orderCounts,
        todayOrders,
        activePickups: 0,
        activeReturns: 0,
        washingCounts,
        overdueTasks,
        collectedRevenue: 0,
        completedPayments: 0,
        failedDeliveries: 0,
        generatedAt: new Date().toISOString(),
      };
    }

    const [ordersByStatus, todayOrders, activePickups, activeReturns, tasksByStatus, overdueTasks, revenue, failedDeliveries] =
      await this.prisma.$transaction([
        this.prisma.order.groupBy({
          by: ['status'],
          where,
          _count: { _all: true },
        }),
        this.prisma.order.count({
          where: { ...where, placedAt: { gte: todayStart } },
        }),
        this.prisma.delivery.count({
          where: {
            ...where,
            type: 'PICKUP',
            status: { in: [DeliveryStatus.ASSIGNED, DeliveryStatus.IN_PROGRESS] },
          },
        }),
        this.prisma.delivery.count({
          where: {
            ...where,
            type: 'RETURN',
            status: { in: [DeliveryStatus.ASSIGNED, DeliveryStatus.IN_PROGRESS] },
          },
        }),
        this.prisma.washingTask.groupBy({
          by: ['status'],
          where,
          _count: { _all: true },
        }),
        this.prisma.washingTask.count({
          where: {
            ...where,
            status: { not: WashingStatus.COMPLETED },
            createdAt: { lt: new Date(Date.now() - 48 * 60 * 60 * 1000) },
          },
        }),
        this.prisma.payment.aggregate({
          where: {
            status: PaymentStatus.COMPLETED,
            order: where,
          },
          _sum: { amount: true },
          _count: { _all: true },
        }),
        this.prisma.delivery.count({
          where: { ...where, status: DeliveryStatus.FAILED },
        }),
      ]);

    return {
      orderCounts: Object.fromEntries(
        ordersByStatus.map((row) => [row.status, row._count._all]),
      ) as Partial<Record<OrderStatus, number>>,
      todayOrders,
      activePickups,
      activeReturns,
      washingCounts: Object.fromEntries(
        tasksByStatus.map((row) => [row.status, row._count._all]),
      ) as Partial<Record<WashingStatus, number>>,
      overdueTasks,
      collectedRevenue: Number(revenue._sum.amount ?? 0),
      completedPayments: revenue._count._all,
      failedDeliveries,
      generatedAt: new Date().toISOString(),
    };
  }

  async branchOverview(user: AuthenticatedUser) {
    const orderScope = this.whereFor(user);
    const branchWhere = this.branchFilter(user);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const overdueCutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);

    const [
      branches,
      ordersByStatus,
      todayOrdersByBranch,
      washingByStatus,
      overdueByBranch,
      deliveriesByStatus,
      employeesByBranch,
      payments,
    ] = await this.prisma.$transaction([
      this.prisma.branch.findMany({
        where: branchWhere,
        select: { id: true, name: true, code: true, city: true, status: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.order.groupBy({
        by: ['branchId', 'status'],
        where: orderScope,
        _count: { _all: true },
      }),
      this.prisma.order.groupBy({
        by: ['branchId'],
        where: { ...orderScope, placedAt: { gte: todayStart } },
        _count: { _all: true },
      }),
      this.prisma.washingTask.groupBy({
        by: ['branchId', 'status'],
        where: orderScope,
        _count: { _all: true },
      }),
      this.prisma.washingTask.groupBy({
        by: ['branchId'],
        where: {
          ...orderScope,
          status: { not: WashingStatus.COMPLETED },
          createdAt: { lt: overdueCutoff },
        },
        _count: { _all: true },
      }),
      this.prisma.delivery.groupBy({
        by: ['branchId', 'type', 'status'],
        where: orderScope,
        _count: { _all: true },
      }),
      this.prisma.branchEmployee.groupBy({
        by: ['branchId'],
        _count: { _all: true },
      }),
      this.prisma.payment.findMany({
        where: { status: PaymentStatus.COMPLETED, order: orderScope },
        select: {
          amount: true,
          order: { select: { branchId: true } },
        },
      }),
    ]);

    const finalStatuses: OrderStatus[] = [
      OrderStatus.DELIVERED,
      OrderStatus.CANCELLED,
      OrderStatus.REJECTED,
    ];

    const rows = new Map<
      string,
      {
        id: string;
        name: string;
        code: string;
        city: string;
        status: string;
        employees: number;
        orders: number;
        todayOrders: number;
        activeOrders: number;
        orderCounts: Record<string, number>;
        collectedRevenue: number;
        completedPayments: number;
        washingInProgress: number;
        overdueTasks: number;
        activePickups: number;
        activeReturns: number;
        failedDeliveries: number;
      }
    >();

    for (const branch of branches) {
      rows.set(branch.id, {
        ...branch,
        status: branch.status,
        employees: 0,
        orders: 0,
        todayOrders: 0,
        activeOrders: 0,
        orderCounts: {},
        collectedRevenue: 0,
        completedPayments: 0,
        washingInProgress: 0,
        overdueTasks: 0,
        activePickups: 0,
        activeReturns: 0,
        failedDeliveries: 0,
      });
    }

    for (const row of ordersByStatus) {
      if (!row.branchId) continue;
      const branch = rows.get(row.branchId);
      if (!branch) continue;
      const count = row._count._all;
      branch.orders += count;
      branch.orderCounts[row.status] = (branch.orderCounts[row.status] ?? 0) + count;
      if (!finalStatuses.includes(row.status)) branch.activeOrders += count;
    }

    for (const row of todayOrdersByBranch) {
      if (!row.branchId) continue;
      const branch = rows.get(row.branchId);
      if (branch) branch.todayOrders = row._count._all;
    }

    for (const row of washingByStatus) {
      if (!row.branchId) continue;
      const branch = rows.get(row.branchId);
      if (!branch) continue;
      if (row.status === WashingStatus.IN_PROGRESS) {
        branch.washingInProgress += row._count._all;
      }
    }

    for (const row of overdueByBranch) {
      if (!row.branchId) continue;
      const branch = rows.get(row.branchId);
      if (branch) branch.overdueTasks = row._count._all;
    }

    for (const row of deliveriesByStatus) {
      const branch = rows.get(row.branchId);
      if (!branch) continue;
      const count = row._count._all;
      const active =
        row.status === DeliveryStatus.ASSIGNED ||
        row.status === DeliveryStatus.IN_PROGRESS;
      if (row.status === DeliveryStatus.FAILED) {
        branch.failedDeliveries += count;
      }
      if (active && row.type === 'PICKUP') branch.activePickups += count;
      if (active && row.type === 'RETURN') branch.activeReturns += count;
    }

    for (const row of employeesByBranch) {
      const branch = rows.get(row.branchId);
      if (branch) branch.employees = row._count._all;
    }

    for (const payment of payments) {
      const branchId = payment.order?.branchId;
      if (!branchId) continue;
      const branch = rows.get(branchId);
      if (!branch) continue;
      branch.collectedRevenue += Number(payment.amount);
      branch.completedPayments += 1;
    }

    const branchRows = [...rows.values()];
    const totals = branchRows.reduce(
      (acc, branch) => {
        acc.todayOrders += branch.todayOrders;
        acc.activeOrders += branch.activeOrders;
        acc.collectedRevenue += branch.collectedRevenue;
        acc.completedPayments += branch.completedPayments;
        acc.washingInProgress += branch.washingInProgress;
        acc.overdueTasks += branch.overdueTasks;
        acc.activePickups += branch.activePickups;
        acc.activeReturns += branch.activeReturns;
        acc.failedDeliveries += branch.failedDeliveries;
        for (const [status, count] of Object.entries(branch.orderCounts)) {
          acc.orderCounts[status] = (acc.orderCounts[status] ?? 0) + count;
        }
        return acc;
      },
      {
        branches: branchRows.length,
        activeBranches: branchRows.filter((branch) => branch.status === 'ACTIVE').length,
        employees: branchRows.reduce((sum, branch) => sum + branch.employees, 0),
        todayOrders: 0,
        activeOrders: 0,
        collectedRevenue: 0,
        completedPayments: 0,
        washingInProgress: 0,
        overdueTasks: 0,
        activePickups: 0,
        activeReturns: 0,
        failedDeliveries: 0,
        orderCounts: {} as Record<string, number>,
      },
    );

    return {
      generatedAt: new Date().toISOString(),
      totals,
      branches: branchRows,
    };
  }

  async revenue(user: AuthenticatedUser, from?: Date, to?: Date) {
    const payments = await this.prisma.payment.findMany({
      where: {
        status: PaymentStatus.COMPLETED,
        order: this.whereFor(user),
        ...(from || to
          ? {
              paidAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
      select: { amount: true, method: true, paidAt: true },
      orderBy: { paidAt: 'asc' },
    });

    const byMethod = payments.reduce<Record<string, number>>((acc, payment) => {
      acc[payment.method] = (acc[payment.method] ?? 0) + Number(payment.amount);
      return acc;
    }, {});

    const byDay = payments.reduce<Record<string, number>>((acc, payment) => {
      const key = payment.paidAt?.toISOString().slice(0, 10) ?? 'unknown';
      acc[key] = (acc[key] ?? 0) + Number(payment.amount);
      return acc;
    }, {});

    return {
      total: payments.reduce((sum, payment) => sum + Number(payment.amount), 0),
      count: payments.length,
      byMethod,
      byDay,
    };
  }

  async popularServices(user: AuthenticatedUser) {
    const groups = await this.prisma.orderItem.groupBy({
      by: ['serviceName'],
      where: { order: this.whereFor(user) },
      _count: { _all: true },
      _sum: { totalPrice: true },
      orderBy: { _count: { serviceName: 'desc' } },
      take: 10,
    });
    return groups.map((row) => ({
      name: row.serviceName,
      orders: row._count._all,
      revenue: Number(row._sum.totalPrice ?? 0),
    }));
  }

  async employeeWorkload(user: AuthenticatedUser) {
    const scope = this.whereFor(user);
    const deliveries = await this.prisma.delivery.groupBy({
      by: ['employeeId'],
      _count: { _all: true },
      where: { ...scope, status: DeliveryStatus.COMPLETED, employeeId: { not: null } },
    });
    const tasks = await this.prisma.washingTask.groupBy({
      by: ['operatorId'],
      _count: { _all: true },
      where: { ...scope, status: WashingStatus.COMPLETED, operatorId: { not: null } },
    });
    const ids = [
      ...new Set([
        ...deliveries.map((row) => row.employeeId).filter(Boolean),
        ...tasks.map((row) => row.operatorId).filter(Boolean),
      ]),
    ] as string[];

    const employees = await this.prisma.employee.findMany({
      where: { id: { in: ids } },
      include: { user: { select: { firstName: true, lastName: true, role: true } } },
    });

    return employees.map((employee) => ({
      id: employee.id,
      name: `${employee.user.firstName} ${employee.user.lastName ?? ''}`.trim(),
      role: employee.user.role,
      deliveries: deliveries.find((row) => row.employeeId === employee.id)?._count._all ?? 0,
      cleaningTasks: tasks.find((row) => row.operatorId === employee.id)?._count._all ?? 0,
    }));
  }
}
