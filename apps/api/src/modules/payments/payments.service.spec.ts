import { describe, expect, it, vi } from 'vitest';
import {
  OrderStatus,
  PaymentKind,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../generated/prisma/client.js';
import { PaymentsService } from './payments.service.js';

const customer = {
  id: 'customer-user',
  role: UserRole.CUSTOMER,
  branchIds: [],
} as never;

const manager = {
  id: 'manager-user',
  role: UserRole.MANAGER,
  branchIds: ['branch-1'],
} as never;

function serviceWithMocks() {
  const order = {
    findUnique: vi.fn().mockResolvedValue({
      id: 'order-1',
      bookingCode: 'BK-001',
      totalAmount: '100.00',
      status: OrderStatus.PLACED,
      customer: { userId: 'customer-user' },
    }),
  };
  const payment = {
    aggregate: vi.fn().mockResolvedValue({ _sum: { amount: null } }),
    findFirst: vi.fn().mockResolvedValue(null),
    findUnique: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue({ id: 'payment-1' }),
    update: vi.fn(),
  };
  const prisma = {
    order,
    payment,
    user: { findMany: vi.fn().mockResolvedValue([]) },
    idempotencyRecord: { findUnique: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(async (callback: (tx: unknown) => unknown) =>
      callback(prisma),
    ),
  };
  const ordersService = { findOne: vi.fn().mockResolvedValue({}) };
  const auditService = { record: vi.fn().mockResolvedValue({}) };
  const notificationsService = {
    notify: vi.fn().mockResolvedValue({}),
    notifyMany: vi.fn().mockResolvedValue({}),
  };
  const configService = { getOrThrow: vi.fn() };
  const service = new PaymentsService(
    prisma as never,
    ordersService as never,
    auditService as never,
    notificationsService as never,
    configService as never,
  );
  return {
    service,
    prisma,
    order,
    payment,
    ordersService,
    auditService,
    notificationsService,
  };
}

describe('PaymentsService.record', () => {
  it('blocks a new deposit while one is already awaiting verification', async () => {
    const { service, payment } = serviceWithMocks();
    payment.findFirst.mockResolvedValue({
      id: 'pending-deposit',
      kind: PaymentKind.DEPOSIT,
      status: PaymentStatus.PENDING,
    });

    await expect(
      service.record(customer, 'order-1', {
        amount: 50,
        method: PaymentMethod.TELEBIRR,
        kind: PaymentKind.DEPOSIT,
      }),
    ).rejects.toThrow('already awaiting verification');
    expect(payment.create).not.toHaveBeenCalled();
  });

  it('allows a deposit retry after the previous attempt failed', async () => {
    const { service, payment } = serviceWithMocks();

    await service.record(customer, 'order-1', {
      amount: 50,
      method: PaymentMethod.TELEBIRR,
      kind: PaymentKind.DEPOSIT,
    });

    expect(payment.create).toHaveBeenCalledTimes(1);
    expect(payment.create.mock.calls[0][0].data).toMatchObject({
      kind: PaymentKind.DEPOSIT,
      status: PaymentStatus.PENDING,
    });
  });

  it('requires the deposit to be verified before a final payment', async () => {
    const { service, order } = serviceWithMocks();
    order.findUnique.mockResolvedValue({
      id: 'order-1',
      bookingCode: 'BK-001',
      totalAmount: '100.00',
      status: OrderStatus.DELIVERED,
      customer: { userId: 'customer-user' },
    });

    await expect(
      service.record(customer, 'order-1', {
        amount: 50,
        method: PaymentMethod.TELEBIRR,
        kind: PaymentKind.FINAL,
      }),
    ).rejects.toThrow('deposit must be verified');
  });
});

describe('PaymentsService.verify', () => {
  it('requires a reason when rejecting a payment', async () => {
    const { service, payment } = serviceWithMocks();
    payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      orderId: 'order-1',
      kind: PaymentKind.DEPOSIT,
      status: PaymentStatus.PENDING,
      providerReference: null,
      notes: null,
    });

    await expect(
      service.verify('payment-1', manager, {
        status: PaymentStatus.FAILED,
      }),
    ).rejects.toThrow('rejection reason is required');
    expect(payment.update).not.toHaveBeenCalled();
  });

  it('notifies the customer with the rejection reason', async () => {
    const { service, payment, notificationsService } = serviceWithMocks();
    payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      orderId: 'order-1',
      kind: PaymentKind.DEPOSIT,
      status: PaymentStatus.PENDING,
      providerReference: null,
      notes: null,
    });
    payment.update.mockResolvedValue({ id: 'payment-1', status: PaymentStatus.FAILED });

    await service.verify('payment-1', manager, {
      status: PaymentStatus.FAILED,
      notes: 'Receipt could not be matched',
    });

    expect(notificationsService.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'customer-user',
        title: 'Payment rejected',
        message: expect.stringContaining('Receipt could not be matched'),
      }),
    );
  });
});
