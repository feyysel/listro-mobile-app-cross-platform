import { describe, expect, it, vi } from 'vitest';
import { UserRole, UserStatus } from '../../generated/prisma/client.js';
import { CustomersService } from './customers.service.js';

function serviceWithMocks() {
  const customer = {
    id: 'customer-1',
    userId: 'customer-user',
    notes: null,
    dateOfBirth: null,
    user: {
      id: 'customer-user',
      email: 'customer@listro.test',
      role: UserRole.CUSTOMER,
      status: UserStatus.ACTIVE,
    },
    _count: { orders: 0 },
  };

  const prisma = {
    customer: {
      findUnique: vi.fn().mockResolvedValue(customer),
      update: vi.fn().mockResolvedValue(customer),
    },
    user: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({
        id: 'customer-user',
        firstName: 'New',
        email: 'new@listro.test',
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        customer: { id: 'customer-1' },
      }),
      update: vi.fn().mockResolvedValue({
        id: 'customer-user',
        firstName: 'Updated',
        email: 'customer@listro.test',
        status: UserStatus.INACTIVE,
      }),
      delete: vi.fn().mockResolvedValue({}),
    },
    refreshToken: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    $transaction: vi.fn(async (arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => unknown)(prisma),
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue({}) };
  const notifications = { notify: vi.fn().mockResolvedValue({ id: 'notification-1' }) };
  const service = new CustomersService(
    prisma as never,
    audit as never,
    notifications as never,
  );

  return { service, prisma, audit, notifications, customer };
}

describe('CustomersService admin management', () => {
  it('creates a customer account with a hashed temporary password', async () => {
    const { service, prisma, audit } = serviceWithMocks();

    await service.create(
      {
        firstName: 'New',
        lastName: 'Customer',
        email: 'NEW@listro.test',
        phone: '0911223344',
        password: 'password-123',
      },
      'admin-user',
    );

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'new@listro.test',
          role: UserRole.CUSTOMER,
          passwordHash: expect.stringMatching(/^scrypt\$/),
          customer: { create: { notes: null, dateOfBirth: null } },
        }),
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CUSTOMER_CREATE', actorUserId: 'admin-user' }),
    );
  });

  it('resets a customer password and revokes sessions', async () => {
    const { service, prisma, audit } = serviceWithMocks();

    await service.resetPassword('customer-1', 'new-password-123', 'admin-user');

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'customer-user' },
        data: { passwordHash: expect.stringMatching(/^scrypt\$/) },
      }),
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'customer-user', revokedAt: null },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CUSTOMER_PASSWORD_RESET' }),
    );
  });

  it('sends an in-app notification to the customer', async () => {
    const { service, notifications } = serviceWithMocks();

    await service.notify(
      'customer-1',
      { title: 'Pickup update', message: 'Your pickup is confirmed.' },
      'admin-user',
    );

    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'customer-user',
        title: 'Pickup update',
        message: 'Your pickup is confirmed.',
      }),
    );
  });

  it('deactivates access by revoking sessions when status is not active', async () => {
    const { service, prisma } = serviceWithMocks();

    await service.updateByAdmin(
      'customer-1',
      { status: UserStatus.INACTIVE },
      'admin-user',
    );

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: UserStatus.INACTIVE },
      }),
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalled();
  });

  it('refuses to delete a customer with order history', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.customer.findUnique.mockResolvedValue({
      id: 'customer-1',
      user: { id: 'customer-user', email: 'customer@listro.test' },
      _count: { orders: 2 },
    });

    await expect(service.remove('customer-1', 'admin-user')).rejects.toThrow(
      'Deactivate the account instead',
    );
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });
});
