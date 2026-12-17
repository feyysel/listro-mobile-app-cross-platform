import { describe, expect, it, vi } from 'vitest';
import {
  DeliveryStatus,
  DeliveryType,
  OrderStatus,
  UserRole,
  WashingStatus,
} from '../../generated/prisma/client.js';
import { OperationsService } from './operations.service.js';

const manager = {
  id: 'user-1',
  employeeId: 'employee-1',
  role: UserRole.MANAGER,
  branchIds: ['branch-1'],
} as never;

const operator = {
  id: 'user-2',
  employeeId: 'employee-1',
  role: UserRole.OPERATOR,
  branchIds: ['branch-1'],
} as never;

const deliveryPartner = {
  id: 'user-3',
  employeeId: 'employee-1',
  role: UserRole.DELIVERY,
  branchIds: ['branch-1'],
} as never;

function serviceWithMocks() {
  const task = {
    id: 'task-1',
    orderId: 'order-1',
    status: WashingStatus.PENDING,
    operatorId: null,
    notes: null,
  };
  const order = {
    id: 'order-1',
    bookingCode: 'BK-001',
    status: OrderStatus.WASHING_IN_PROGRESS,
    branchId: 'branch-1',
    pickupAddressId: 'pickup-address',
    returnAddressId: 'return-address',
    totalAmount: 1000,
    currency: 'ETB',
  };

  const prisma = {
    washingTask: {
      findUnique: vi.fn().mockResolvedValue(task),
      findMany: vi.fn().mockResolvedValue([{ status: WashingStatus.COMPLETED }]),
      count: vi.fn().mockResolvedValue(1),
      update: vi.fn(),
    },
    order: {
      findUnique: vi.fn().mockImplementation(async ({ select }: { select?: { customer?: boolean } } = {}) =>
        select?.customer ? { customer: { userId: 'customer-user' } } : order,
      ),
    },
    employee: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'employee-2',
        user: { id: 'delivery-user' },
      }),
    },
    payment: {
      aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 0 } }),
    },
    delivery: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue({ id: 'delivery-1' }),
    },
    user: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(async (arg: unknown) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      return (arg as (tx: unknown) => unknown)(prisma);
    }),
  };
  const ordersService = {
    transition: vi.fn().mockImplementation(async (_id: string, to: OrderStatus) => {
      order.status = to;
      return {};
    }),
  };
  const auditService = { record: vi.fn().mockResolvedValue({}) };
  const notificationsService = {
    notify: vi.fn().mockResolvedValue({}),
    notifyMany: vi.fn().mockResolvedValue({}),
  };

  const service = new OperationsService(
    prisma as never,
    ordersService as never,
    auditService as never,
    notificationsService as never,
  );

  return { service, prisma, ordersService, order, notificationsService };
}

describe('OperationsService.createReturn', () => {
  it('notifies the customer to pay the final balance when a return is assigned', async () => {
    const { service, prisma, order, notificationsService } = serviceWithMocks();
    order.status = OrderStatus.READY_FOR_DELIVERY;
    prisma.delivery.create.mockResolvedValue({ id: 'delivery-return' });
    prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: 400 } });

    await service.createReturn('order-1', 'employee-2', manager);

    const customerNotice = notificationsService.notify.mock.calls
      .map(([payload]) => payload as Record<string, unknown>)
      .find((payload) => payload.userId === 'customer-user');

    expect(customerNotice).toMatchObject({
      title: 'Your shoes are on the way',
      data: {
        deliveryId: 'delivery-return',
        orderId: 'order-1',
        requiresPayment: true,
        outstanding: 600,
        paymentKind: 'FINAL',
        action: 'PAY_FINAL_BALANCE',
      },
    });
    expect(customerNotice?.message).toContain('final balance');
    expect(customerNotice?.message).toContain('ETB 600.00');
  });
});

describe('OperationsService.updateTaskStatus', () => {
  it('requires an assigned operator before cleaning can start', async () => {
    const { service, prisma } = serviceWithMocks();

    await expect(
      service.updateTaskStatus('task-1', WashingStatus.IN_PROGRESS, manager),
    ).rejects.toThrow('Assign an operator before starting cleaning');
    expect(prisma.washingTask.update).not.toHaveBeenCalled();
  });
});

describe('OperationsService.markReady', () => {
  it('creates an unassigned return delivery for the manager to assign', async () => {
    const { service, prisma } = serviceWithMocks();

    await service.markReady('order-1', manager);

    expect(prisma.delivery.create).toHaveBeenCalledTimes(1);
    expect(prisma.delivery.create.mock.calls[0][0].data).toMatchObject({
      employeeId: null,
      status: DeliveryStatus.PENDING,
      type: 'RETURN',
    });
  });

  it('refuses to mark an order ready until every cleaning task is completed', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.washingTask.findMany.mockResolvedValue([
      { status: WashingStatus.IN_PROGRESS, operatorId: 'employee-1' },
    ]);

    await expect(service.markReady('order-1', manager)).rejects.toThrow(
      'All cleaning tasks must be completed first',
    );
    expect(prisma.delivery.create).not.toHaveBeenCalled();
  });

  it('blocks operators from marking ready an order that is not assigned to them', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.washingTask.findMany.mockResolvedValue([
      { status: WashingStatus.COMPLETED, operatorId: 'employee-2' },
    ]);

    await expect(service.markReady('order-1', operator)).rejects.toThrow(
      'This order is not assigned to you',
    );
  });
});

describe('OperationsService delivery contact details', () => {
  it('includes customer name, phone and address for assigned deliveries', async () => {
    const { service, prisma } = serviceWithMocks();

    const result = await service.myDeliveries(deliveryPartner);

    const args = prisma.delivery.findMany.mock.calls[0][0];
    expect(result.items).toEqual([]);
    expect(args.include.address).toBe(true);
    expect(
      args.include.order.select.customer.select.user.select,
    ).toMatchObject({ firstName: true, lastName: true, phone: true });
  });

  it('includes the delivery address when listing order deliveries', async () => {
    const { service, prisma } = serviceWithMocks();

    const result = await service.orderDeliveries('order-1');

    expect(prisma.delivery.findMany.mock.calls[0][0].include.address).toBe(true);
    expect(result.meta.total).toBe(0);
  });
});

describe('OperationsService branch scope', () => {
  const admin = {
    id: 'user-4',
    employeeId: null,
    role: UserRole.ADMIN,
    branchIds: [],
  } as never;

  it('lets admins list cleaning tasks across all branches', async () => {
    const { service, prisma } = serviceWithMocks();

    await service.centerTasks(admin);

    expect(prisma.washingTask.findMany.mock.calls[0][0].where).toEqual({});
  });

  it('scopes admin cleaning tasks to the selected branch', async () => {
    const { service, prisma } = serviceWithMocks();

    await service.centerTasks({ ...admin, branchIds: ['branch-2'] } as never);

    expect(prisma.washingTask.findMany.mock.calls[0][0].where).toEqual({
      branchId: { in: ['branch-2'] },
    });
  });

  it('lists deliveries across all branches for admins without a branch scope', async () => {
    const { service, prisma } = serviceWithMocks();

    await service.centerDeliveries(admin);

    expect(prisma.delivery.findMany.mock.calls[0][0].where).toEqual({});
  });

  it('scopes deliveries to the selected branch', async () => {
    const { service, prisma } = serviceWithMocks();

    await service.centerDeliveries({ ...manager, branchIds: ['branch-1'] } as never);

    expect(prisma.delivery.findMany.mock.calls[0][0].where).toEqual({
      branchId: { in: ['branch-1'] },
    });
  });

  it('returns no deliveries for staff without a branch scope', async () => {
    const { service, prisma } = serviceWithMocks();

    await expect(
      service.centerDeliveries({ ...manager, branchIds: [] } as never),
    ).resolves.toEqual({ items: [], meta: { page: 1, limit: 10, total: 0, pages: 1 } });
    expect(prisma.delivery.findMany).not.toHaveBeenCalled();
  });
});

describe('OperationsService.reassignDelivery', () => {
  it('blocks return delivery assignment before cleaning makes the order ready', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.delivery.findUnique.mockResolvedValue({
      id: 'delivery-1',
      type: DeliveryType.RETURN,
      order: { status: OrderStatus.WASHING_IN_PROGRESS },
    });

    await expect(
      service.reassignDelivery('delivery-1', 'employee-2', manager, 'Reassign'),
    ).rejects.toThrow(
      'Return delivery can only be assigned after cleaning is completed and the order is ready',
    );
  });
});
