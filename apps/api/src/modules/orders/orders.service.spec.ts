import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/client.js';
import { LIVE_ORDER_STATUSES } from '../../common/order-transitions.js';
import { OrdersService } from './orders.service.js';

function serviceWithMockPrisma() {
  const order = {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
    count: vi.fn().mockResolvedValue(0),
  };
  const prisma = {
    order,
    $transaction: vi.fn(async () => [[], 0]),
  };
  const service = new OrdersService(prisma as never, {} as never, {} as never);
  return { service, order };
}

const manager = {
  id: 'user-1',
  role: UserRole.MANAGER,
  branchIds: ['branch-1'],
} as never;

const operator = {
  id: 'user-2',
  employeeId: 'employee-1',
  role: UserRole.OPERATOR,
  branchIds: ['branch-1'],
} as never;

describe('OrdersService.findAll', () => {
  it('limits the list to live statuses when liveOnly is requested', async () => {
    const { service, order } = serviceWithMockPrisma();

    await service.findAll(manager, { page: 1, limit: 20, liveOnly: true });

    expect(order.findMany.mock.calls[0][0].where.status.in).toEqual(
      LIVE_ORDER_STATUSES,
    );
  });

  it('includes payment records when requested', async () => {
    const { service, order } = serviceWithMockPrisma();

    await service.findAll(manager, {
      page: 1,
      limit: 20,
      status: 'DELIVERED' as never,
      includePayments: true,
    });

    expect(order.findMany.mock.calls[0][0].include.payments).toBeDefined();
  });

  it('limits operator lists to orders with tasks assigned to them', async () => {
    const { service, order } = serviceWithMockPrisma();

    await service.findAll(operator, { page: 1, limit: 20 });

    expect(order.findMany.mock.calls[0][0].where.washingTasks).toEqual({
      some: { operatorId: 'employee-1' },
    });
  });
});

describe('OrdersService.findOne', () => {
  it('rejects operators who are not assigned to the order', async () => {
    const { service, order } = serviceWithMockPrisma();
    order.findUnique.mockResolvedValue({
      id: 'order-1',
      customerId: 'customer-1',
      branchId: 'branch-1',
      customer: { user: { id: 'customer-user' } },
      items: [{ washingTask: { operatorId: 'employee-2' } }],
    });

    await expect(service.findOne(operator, 'order-1')).rejects.toThrow(
      'You are not assigned to this order',
    );
  });
});

function createServiceWithMocks() {
  const tx = {
    order: {
      create: vi.fn().mockResolvedValue({
        id: 'order-1',
        bookingCode: 'LST-1',
        status: 'PLACED',
        items: [],
      }),
    },
    orderItem: { findMany: vi.fn().mockResolvedValue([{ id: 'item-1' }]) },
    washingTask: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    idempotencyRecord: { create: vi.fn() },
  };
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue({ customer: { id: 'customer-1' } }),
      findMany: vi.fn().mockResolvedValue([{ id: 'manager-1' }]),
    },
    address: { findFirst: vi.fn().mockResolvedValue({ id: 'address-1' }) },
    branch: { findFirst: vi.fn().mockResolvedValue({ id: 'branch-2' }) },
    branchService: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'branch-service-1',
        price: 120,
        service: { name: 'Deep clean' },
      }),
    },
    order: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'order-1',
        customerId: 'customer-1',
        branchId: 'branch-2',
        customer: { user: { id: 'customer-user' } },
        items: [],
        payments: [],
      }),
    },
    fileAsset: { findMany: vi.fn().mockResolvedValue([]) },
    idempotencyRecord: { findUnique: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(async (arg: unknown) =>
      typeof arg === 'function' ? arg(tx) : [[], 0],
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const notifications = {
    notifyMany: vi.fn().mockResolvedValue(undefined),
    notify: vi.fn().mockResolvedValue(undefined),
  };
  return {
    service: new OrdersService(
      prisma as never,
      audit as never,
      notifications as never,
    ),
    prisma,
    tx,
    notifications,
  };
}

const customer = {
  id: 'customer-user',
  role: UserRole.CUSTOMER,
  customerId: 'customer-1',
} as never;

const createInput = {
  pickupAddressId: 'address-1',
  branchId: 'branch-2',
  items: [{ serviceId: 'service-1', shoeCategory: 'Sneakers' }],
};

describe('OrdersService.create branch routing', () => {
  it('requires customers to choose a branch before ordering', async () => {
    const { service, prisma } = createServiceWithMocks();

    await expect(
      service.create(customer, { ...createInput, branchId: null }),
    ).rejects.toThrow('Choose a nearby cleaning center to place your order');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a branch that is not active or no longer exists', async () => {
    const { service, prisma } = createServiceWithMocks();
    prisma.branch.findFirst.mockResolvedValue(null);

    await expect(service.create(customer, createInput)).rejects.toThrow(
      'Selected cleaning center is not available',
    );
  });

  it('routes the order and notifications only to the chosen branch', async () => {
    const { service, prisma, tx, notifications } = createServiceWithMocks();

    const result = await service.create(customer, createInput);

    expect(prisma.branch.findFirst).toHaveBeenCalledWith({
      where: { id: 'branch-2', status: 'ACTIVE' },
    });
    expect(tx.order.create.mock.calls[0][0].data.branchId).toBe('branch-2');
    expect(tx.washingTask.createMany.mock.calls[0][0].data).toEqual([
      { orderItemId: 'item-1', orderId: 'order-1', branchId: 'branch-2' },
    ]);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { role: UserRole.ADMIN },
            { employee: { branchMemberships: { some: { branchId: 'branch-2' } } } },
          ],
        }),
      }),
    );
    expect(notifications.notifyMany).toHaveBeenCalledWith(
      ['customer-user', 'manager-1'],
      expect.objectContaining({ type: 'order.placed' }),
    );
    expect(result.id).toBe('order-1');
  });

  it('still assigns the default active branch to staff-created orders', async () => {
    const { service, prisma } = createServiceWithMocks();

    await service.create(
      { id: 'admin-user', role: UserRole.ADMIN, customerId: 'customer-1' } as never,
      { ...createInput, branchId: null },
    );

    expect(prisma.branch.findFirst).toHaveBeenCalledWith({
      where: { status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
  });
});
