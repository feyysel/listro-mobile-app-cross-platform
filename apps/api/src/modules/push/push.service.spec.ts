import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PushPlatform } from '../../generated/prisma/client.js';
import { PushService } from './push.service.js';

function setup() {
  const prisma = {
    pushSubscription: {
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      upsert: vi.fn().mockResolvedValue({ id: 'subscription-1', platform: PushPlatform.WEB }),
      findMany: vi.fn().mockResolvedValue([]),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    systemSetting: {
      findMany: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockResolvedValue({}),
    },
  };
  const config = { get: vi.fn().mockReturnValue(undefined) };
  const service = new PushService(prisma as never, config as never);

  return { service, prisma, config };
}

describe('PushService.subscribe', () => {
  it('moves an existing browser endpoint to the current user', async () => {
    const { service, prisma } = setup();

    await service.subscribe(
      'user-1',
      {
        platform: PushPlatform.WEB,
        token: 'https://push.example/endpoint',
        keys: { p256dh: 'public-key', auth: 'auth-secret' },
      },
      'Mozilla/5.0',
    );

    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: {
        token: 'https://push.example/endpoint',
        userId: { not: 'user-1' },
      },
    });
    expect(prisma.pushSubscription.upsert).toHaveBeenCalledWith({
      where: { token: 'https://push.example/endpoint' },
      update: {
        userId: 'user-1',
        platform: PushPlatform.WEB,
        p256dh: 'public-key',
        auth: 'auth-secret',
        userAgent: 'Mozilla/5.0',
      },
      create: {
        userId: 'user-1',
        platform: PushPlatform.WEB,
        token: 'https://push.example/endpoint',
        p256dh: 'public-key',
        auth: 'auth-secret',
        userAgent: 'Mozilla/5.0',
      },
      select: { id: true, platform: true },
    });
  });

  it('rejects a browser subscription without encryption keys', async () => {
    const { service, prisma } = setup();

    await expect(
      service.subscribe('user-1', {
        platform: PushPlatform.WEB,
        token: 'https://push.example/endpoint',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.pushSubscription.upsert).not.toHaveBeenCalled();
  });

  it('accepts a mobile device token without browser keys', async () => {
    const { service, prisma } = setup();

    await service.subscribe('user-1', {
      platform: PushPlatform.ANDROID,
      token: 'fcm-device-token',
    });

    expect(prisma.pushSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          platform: PushPlatform.ANDROID,
          p256dh: null,
          auth: null,
        }),
      }),
    );
  });
});

describe('PushService.unsubscribe', () => {
  it('only removes the token from the current user', async () => {
    const { service, prisma } = setup();

    await service.unsubscribe('user-1', 'fcm-device-token');

    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', token: 'fcm-device-token' },
    });
  });
});

describe('PushService.status', () => {
  it('totals subscriptions by platform', async () => {
    const { service, prisma } = setup();
    prisma.pushSubscription.groupBy.mockResolvedValue([
      { platform: PushPlatform.WEB, _count: { _all: 2 } },
      { platform: PushPlatform.ANDROID, _count: { _all: 1 } },
    ]);

    await expect(service.status('user-1')).resolves.toEqual({
      total: 3,
      platforms: { WEB: 2, ANDROID: 1 },
    });
    expect(prisma.pushSubscription.groupBy).toHaveBeenCalledWith({
      by: ['platform'],
      where: { userId: 'user-1' },
      _count: { _all: true },
    });
  });
});

describe('PushService.sendToUsers', () => {
  it('deduplicates recipients and fans out to each subscription', async () => {
    const { service, prisma } = setup();
    prisma.pushSubscription.findMany.mockResolvedValue([
      {
        id: 'subscription-1',
        platform: PushPlatform.ANDROID,
        token: 'fcm-device-token',
        p256dh: null,
        auth: null,
      },
    ]);
    const internals = service as unknown as {
      sendToSubscription: (subscription: unknown, payload: unknown) => Promise<boolean>;
    };
    const send = vi.spyOn(internals, 'sendToSubscription').mockResolvedValue(true);

    const result = await service.sendToUsers(['user-1', 'user-1', ''], {
      title: 'Order updated',
      body: 'Your order is being cleaned',
      type: 'order.updated',
      data: { orderId: 'order-1' },
    });

    expect(result).toEqual({ subscriptions: 1, delivered: 1 });
    expect(prisma.pushSubscription.findMany).toHaveBeenCalledWith({
      where: { userId: { in: ['user-1'] } },
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ token: 'fcm-device-token' }),
      expect.objectContaining({ title: 'Order updated' }),
    );
  });

  it('does nothing when the recipients have no registered devices', async () => {
    const { service, prisma } = setup();

    await expect(
      service.sendToUsers(['user-1'], {
        title: 'Order updated',
        body: 'Your order is being cleaned',
      }),
    ).resolves.toEqual({ subscriptions: 0, delivered: 0 });

    expect(prisma.pushSubscription.findMany).toHaveBeenCalledTimes(1);
  });
});

describe('PushService.publicKey', () => {
  it('generates and stores VAPID keys when none are configured', async () => {
    const { service, prisma } = setup();

    const key = await service.publicKey();

    expect(key).toBeTruthy();
    expect(prisma.systemSetting.upsert).toHaveBeenCalledTimes(2);
  });
});
