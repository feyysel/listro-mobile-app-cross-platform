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
  };

  const prisma = {
    washingTask: {
      findUnique: vi.fn().mockResolvedValue(task),
      findMany: vi.fn().mockResolvedValue([{ status: WashingStatus.COMPLETED }]),
      update: vi.fn(),
    },
    order: {
      findUnique: vi.fn().mockImplementation(async ({ select }: { select?: { customer?: boolean } } = {}) =>
        select?.customer ? { customer: { userId: 'customer-user' } } : order,
      ),
    },
    delivery: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'delivery-1' }),
    },
    user: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(prisma)),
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

  return { service, prisma, ordersService, order };
}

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
