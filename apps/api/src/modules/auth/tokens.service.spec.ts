import { describe, expect, it, vi } from 'vitest';
import { TokensService } from './tokens.service.js';

function setup() {
  const stored = {
    id: 'refresh-1',
    userId: 'user-1',
    familyId: 'family-1',
    tokenHash: 'hash',
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
  };

  const tx = {
    refreshToken: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue({ id: 'refresh-2' }),
      update: vi.fn().mockResolvedValue({}),
    },
  };
  const prisma = {
    refreshToken: { findUnique: vi.fn().mockResolvedValue(stored) },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'user-1',
        email: 'user@example.com',
        role: 'CUSTOMER',
        status: 'ACTIVE',
      }),
    },
    $transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const config = {
    get: vi.fn((_key: string, fallback?: string) => fallback),
    getOrThrow: vi.fn(() => 'test-secret'),
  };
  const jwt = { signAsync: vi.fn().mockResolvedValue('access-token') };
  const service = new TokensService(jwt as never, config as never, prisma as never);

  return { service, prisma, tx };
}

describe('TokensService.rotate', () => {
  it('refuses a concurrent rotation that already claimed the token', async () => {
    const { service, tx } = setup();

    await expect(service.rotate('refresh-token')).rejects.toThrow(
      'Refresh token was already used',
    );
    expect(tx.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: 'refresh-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(tx.refreshToken.create).not.toHaveBeenCalled();
  });
});
