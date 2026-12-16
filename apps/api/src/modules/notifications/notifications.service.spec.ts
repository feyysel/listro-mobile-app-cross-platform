import { describe, expect, it, vi } from 'vitest';
import { NotificationsService } from './notifications.service.js';

function setup() {
  const notification = {
    id: 'notification-1',
    type: 'order.updated',
    title: 'Order updated',
    message: 'Your order is being cleaned',
    data: { orderId: 'order-1' },
    isRead: false,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
  };
  const prisma = {
    notification: {
      create: vi.fn().mockResolvedValue(notification),
      deleteMany: vi.fn().mockResolvedValue({ count: 3 }),
    },
  };
  const realtime = { publishToUsers: vi.fn() };
  const push = { sendToUsers: vi.fn().mockResolvedValue(undefined) };
  const service = new NotificationsService(
    prisma as never,
    realtime as never,
    push as never,
  );

  return { service, prisma, realtime, push, notification };
}

describe('NotificationsService.notify', () => {
  it('persists, streams, and pushes the notification to the recipient', async () => {
    const { service, prisma, realtime, push, notification } = setup();

    const result = await service.notify({
      userId: 'user-1',
      type: 'order.updated',
      title: 'Order updated',
      message: 'Your order is being cleaned',
      data: { orderId: 'order-1' },
    });

    expect(result).toBe(notification);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        type: 'order.updated',
        title: 'Order updated',
        message: 'Your order is being cleaned',
        data: { orderId: 'order-1' },
      },
    });
    expect(realtime.publishToUsers).toHaveBeenCalledWith(
      ['user-1'],
      expect.objectContaining({
        id: 'notification:notification-1',
        type: 'notification',
        data: expect.objectContaining({ id: 'notification-1' }),
      }),
    );
    expect(push.sendToUsers).toHaveBeenCalledWith(['user-1'], {
      title: 'Order updated',
      body: 'Your order is being cleaned',
      type: 'order.updated',
      data: { orderId: 'order-1' },
    });
  });

  it('does not wait for slow push delivery before returning', async () => {
    const { service, push, notification } = setup();
    push.sendToUsers.mockImplementation(() => new Promise<never>(() => undefined));

    const startedAt = Date.now();
    await expect(
      service.notify({
        userId: 'user-1',
        type: 'order.updated',
        title: 'Order updated',
        message: 'Your order is being cleaned',
      }),
    ).resolves.toBe(notification);

    expect(Date.now() - startedAt).toBeLessThan(500);
    expect(push.sendToUsers).toHaveBeenCalledOnce();
  });

  it('still resolves when push delivery fails', async () => {
    const { service, push, notification } = setup();
    push.sendToUsers.mockRejectedValue(new Error('push offline'));

    await expect(
      service.notify({
        userId: 'user-1',
        type: 'order.updated',
        title: 'Order updated',
        message: 'Your order is being cleaned',
      }),
    ).resolves.toBe(notification);
  });
});

describe('NotificationsService.notifyMany', () => {
  it('deduplicates recipients and pushes once for the whole group', async () => {
    const { service, prisma, push } = setup();

    await service.notifyMany(['user-1', 'user-2', 'user-1', ''], {
      type: 'order.updated',
      title: 'Order updated',
      message: 'Your order is being cleaned',
    });

    expect(prisma.notification.create).toHaveBeenCalledTimes(2);
    expect(push.sendToUsers).toHaveBeenCalledTimes(1);
    expect(push.sendToUsers).toHaveBeenCalledWith(['user-1', 'user-2'], {
      title: 'Order updated',
      body: 'Your order is being cleaned',
      type: 'order.updated',
      data: undefined,
    });
  });
});

describe('NotificationsService.clearAll', () => {
  it('deletes only the signed-in user’s notifications and tells their devices', async () => {
    const { service, prisma, realtime } = setup();

    await expect(service.clearAll('user-1')).resolves.toEqual({ removed: 3 });

    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(realtime.publishToUsers).toHaveBeenCalledWith(
      ['user-1'],
      expect.objectContaining({ type: 'notification', data: { cleared: true } }),
    );
  });
});
