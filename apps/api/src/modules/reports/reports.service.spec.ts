import { describe, expect, it, vi } from 'vitest';
import {
  DeliveryStatus,
  OrderStatus,
  PaymentStatus,
  UserRole,
  WashingStatus,
} from '../../generated/prisma/client.js';
import { ReportsService } from './reports.service.js';

const admin = {
  id: 'admin-user',
  role: UserRole.ADMIN,
  branchIds: [],
  activeBranchId: null,
  allBranches: true,
} as never;

const manager = {
  id: 'manager-user',
  role: UserRole.MANAGER,
  branchIds: ['branch-1'],
  activeBranchId: 'branch-1',
  allBranches: false,
} as never;

const branches = [
  { id: 'branch-1', name: 'Bole', code: 'B1', city: 'Addis Ababa', status: 'ACTIVE' },
];

function serviceWithMocks() {
  const branch = { findMany: vi.fn().mockResolvedValue(branches) };

  const order = {
    findMany: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    groupBy: vi.fn(async (args: { by: string[]; where?: { placedAt?: unknown } }) => {
      if (args.where?.placedAt) {
        return [{ branchId: 'branch-1', _count: { _all: 2 } }];
      }
      return [
        { branchId: 'branch-1', status: OrderStatus.PLACED, _count: { _all: 3 } },
        { branchId: 'branch-1', status: OrderStatus.DELIVERED, _count: { _all: 1 } },
      ];
    }),
  };

  const washingTask = {
    findMany: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    groupBy: vi.fn(async (args: { by: string[]; where?: { createdAt?: unknown } }) => {
      if (args.by.length === 1 && args.by[0] === 'branchId') {
        return [{ branchId: 'branch-1', _count: { _all: 1 } }];
      }
      if (args.by.includes('branchId')) {
        return [
          {
            branchId: 'branch-1',
            status: WashingStatus.IN_PROGRESS,
            _count: { _all: 2 },
          },
        ];
      }
      return [{ status: WashingStatus.COMPLETED, _count: { _all: 5 } }];
    }),
  };

  const delivery = {
    count: vi.fn().mockResolvedValue(0),
    groupBy: vi.fn().mockResolvedValue([
      {
        branchId: 'branch-1',
        type: 'PICKUP',
        status: DeliveryStatus.IN_PROGRESS,
        _count: { _all: 2 },
      },
      {
        branchId: 'branch-1',
        type: 'RETURN',
        status: DeliveryStatus.ASSIGNED,
        _count: { _all: 1 },
      },
      {
        branchId: 'branch-1',
        type: 'RETURN',
        status: DeliveryStatus.FAILED,
        _count: { _all: 1 },
      },
    ]),
  };

  const branchEmployee = {
    groupBy: vi.fn().mockResolvedValue([{ branchId: 'branch-1', _count: { _all: 4 } }]),
  };

  const payment = {
    findMany: vi.fn().mockResolvedValue([
      { amount: '120.50', method: 'CASH', paidAt: new Date('2026-01-01T10:00:00Z'), order: { branchId: 'branch-1' } },
      { amount: '50.00', method: 'CARD', paidAt: new Date('2026-01-02T10:00:00Z'), order: { branchId: 'branch-1' } },
    ]),
    aggregate: vi.fn().mockResolvedValue({ _sum: { amount: null }, _count: { _all: 0 } }),
  };

  const orderItem = { groupBy: vi.fn().mockResolvedValue([]) };
  const employee = { findMany: vi.fn().mockResolvedValue([]) };

  const prisma = {
    branch,
    order,
    washingTask,
    delivery,
    branchEmployee,
    payment,
    orderItem,
    employee,
    $transaction: vi.fn(async (operations: Array<Promise<unknown>>) =>
      Promise.all(operations),
    ),
  };

  const service = new ReportsService(prisma as never);
  return {
    service,
    prisma,
    branch,
    order,
    washingTask,
    delivery,
    branchEmployee,
    payment,
  };
}

describe('ReportsService.branchOverview', () => {
  it('aggregates per-branch and network totals for an admin', async () => {
    const { service } = serviceWithMocks();

    const overview = await service.branchOverview(admin);

    expect(overview.totals).toMatchObject({
      branches: 1,
      activeBranches: 1,
      employees: 4,
      todayOrders: 2,
      activeOrders: 3,
      collectedRevenue: 170.5,
      completedPayments: 2,
      washingInProgress: 2,
      overdueTasks: 1,
      activePickups: 2,
      activeReturns: 1,
      failedDeliveries: 1,
    });
    expect(overview.totals.orderCounts).toEqual({
      [OrderStatus.PLACED]: 3,
      [OrderStatus.DELIVERED]: 1,
    });

    expect(overview.branches).toHaveLength(1);
    expect(overview.branches[0]).toMatchObject({
      id: 'branch-1',
      name: 'Bole',
      orders: 4,
      todayOrders: 2,
      activeOrders: 3,
      collectedRevenue: 170.5,
      completedPayments: 2,
      washingInProgress: 2,
      overdueTasks: 1,
      activePickups: 2,
      activeReturns: 1,
      failedDeliveries: 1,
    });
  });

  it('does not restrict branches or orders for a global admin', async () => {
    const { service, branch, order, payment } = serviceWithMocks();

    await service.branchOverview(admin);

    expect(branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} }),
    );
    expect(order.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} }),
    );
    expect(payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: PaymentStatus.COMPLETED, order: {} },
      }),
    );
  });

  it('scopes branches and orders to a manager branch', async () => {
    const { service, branch, order, payment } = serviceWithMocks();

    await service.branchOverview(manager);

    expect(branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['branch-1'] } } }),
    );
    expect(order.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { branchId: { in: ['branch-1'] } } }),
    );
    expect(payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: PaymentStatus.COMPLETED,
          order: { branchId: { in: ['branch-1'] } },
        },
      }),
    );
  });
});

describe('ReportsService.revenue', () => {
  it('sums completed payments and groups by method and day', async () => {
    const { service, payment } = serviceWithMocks();

    const result = await service.revenue(manager);

    expect(result.total).toBe(170.5);
    expect(result.count).toBe(2);
    expect(result.byMethod).toEqual({ CASH: 120.5, CARD: 50 });
    expect(result.byDay).toEqual({ '2026-01-01': 120.5, '2026-01-02': 50 });
    expect(payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: PaymentStatus.COMPLETED,
          order: { branchId: { in: ['branch-1'] } },
        },
      }),
    );
  });
});
