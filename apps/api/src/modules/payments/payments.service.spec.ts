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
  const fileAsset = {
    findUnique: vi.fn().mockResolvedValue({
      id: 'receipt-1',
      ownerUserId: 'customer-user',
      entityId: null,
      entityType: null,
      contentType: 'image/jpeg',
    }),
    findMany: vi.fn().mockResolvedValue([]),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const prisma = {
    order,
    payment,
    fileAsset,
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
    fileAsset,
    ordersService,
    auditService,
    notificationsService,
  };
}

describe('PaymentsService.findAll', () => {
  it('returns paged/filtered payments for managers', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.payment.findMany = vi.fn().mockResolvedValue([{ id: 'p1' }]);
    prisma.payment.count = vi.fn().mockResolvedValue(1);
    prisma.$transaction = vi.fn(async (ops: any[]) => Promise.all(ops));

    const result = await service.findAll(manager, { page: 1, limit: 10, status: PaymentStatus.PENDING, method: PaymentMethod.TELEBIRR, kind: PaymentKind.DEPOSIT, search: 'BK' });

    expect(prisma.payment.findMany.mock.calls[0][0].where).toMatchObject({ status: PaymentStatus.PENDING, method: PaymentMethod.TELEBIRR, kind: PaymentKind.DEPOSIT });
    expect(result).toEqual({ items: [{ id: 'p1', receipt: null }], meta: { page: 1, limit: 10, total: 1, pages: 1 } });
  });
});

describe('PaymentsService.record', () => {
  it('requires a receipt image for customer payments', async () => {
    const { service, payment } = serviceWithMocks();

    await expect(
      service.record(customer, 'order-1', {
        amount: 50,
        method: PaymentMethod.TELEBIRR,
        kind: PaymentKind.DEPOSIT,
      }),
    ).rejects.toThrow('Upload a payment receipt');
    expect(payment.create).not.toHaveBeenCalled();
  });

  it('rejects a receipt that is already attached to another payment', async () => {
    const { service, payment, fileAsset } = serviceWithMocks();
    fileAsset.findUnique.mockResolvedValue({
      id: 'receipt-1',
      ownerUserId: 'customer-user',
      entityId: 'payment-other',
      entityType: 'PAYMENT_RECEIPT',
      contentType: 'image/jpeg',
    });

    await expect(
      service.record(customer, 'order-1', {
        amount: 50,
        method: PaymentMethod.TELEBIRR,
        kind: PaymentKind.DEPOSIT,
        receiptAssetId: 'receipt-1',
      }),
    ).rejects.toThrow('already been used');
    expect(payment.create).not.toHaveBeenCalled();
  });

  it('links an uploaded receipt to the payment', async () => {
    const { service, payment, fileAsset } = serviceWithMocks();
    fileAsset.findUnique.mockResolvedValue({
      id: 'receipt-1',
      ownerUserId: 'customer-user',
      entityId: null,
      entityType: 'PAYMENT_RECEIPT',
      contentType: 'image/jpeg',
    });

    await service.record(customer, 'order-1', {
      amount: 50,
      method: PaymentMethod.TELEBIRR,
      kind: PaymentKind.DEPOSIT,
      receiptAssetId: 'receipt-1',
    });

    expect(fileAsset.updateMany).toHaveBeenCalledWith({
      where: { id: 'receipt-1', entityId: null },
      data: { entityType: 'PAYMENT_RECEIPT', entityId: 'payment-1' },
    });
    expect(payment.create).toHaveBeenCalledTimes(1);
  });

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
        receiptAssetId: 'receipt-1',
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
      receiptAssetId: 'receipt-1',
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
        receiptAssetId: 'receipt-1',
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
