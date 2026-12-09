import { describe, expect, it, vi } from 'vitest';
import { hashPassword } from '../../common/password.js';
import { AuthService } from './auth.service.js';

const userId = 'user-1';

async function serviceWithMocks(passwordHash: string) {
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: userId,
        passwordHash,
        status: 'ACTIVE',
      }),
      update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: userId,
          firstName: 'Dawa',
          lastName: 'Tesfaye',
          email: 'dawa@example.com',
          phone: '+251900000000',
          role: 'CUSTOMER',
          ...data,
        }),
      ),
    },
  };
  const tokens = { revokeAllForUser: vi.fn().mockResolvedValue(undefined) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new AuthService(
    prisma as never,
    tokens as never,
    audit as never,
    {} as never,
  );
  return { service, prisma, tokens, audit };
}

describe('AuthService account self-service', () => {
  it('rejects a password change when the current password is wrong', async () => {
    const { service, prisma, tokens } = await serviceWithMocks(
      await hashPassword('old-password'),
    );

    await expect(
      service.changePassword(userId, {
        currentPassword: 'wrong-password',
        newPassword: 'new-password-123',
      }),
    ).rejects.toThrow('Current password is incorrect');

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('changes the password, revokes sessions and records an audit event', async () => {
    const { service, prisma, tokens, audit } = await serviceWithMocks(
      await hashPassword('old-password'),
    );

    await expect(
      service.changePassword(userId, {
        currentPassword: 'old-password',
        newPassword: 'new-password-123',
      }),
    ).resolves.toEqual({ success: true });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: userId },
        data: { passwordHash: expect.stringMatching(/^scrypt\$/) },
      }),
    );
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith(userId);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_PASSWORD_CHANGED' }),
    );
  });

  it('updates profile fields and records an audit event', async () => {
    const { service, prisma, audit } = await serviceWithMocks('unused');

    await expect(
      service.updateProfile(userId, {
        firstName: 'Dawit',
        phone: '+251911111111',
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        id: userId,
        firstName: 'Dawit',
        phone: '+251911111111',
      }),
    );

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: userId },
        data: { firstName: 'Dawit', phone: '+251911111111' },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_PROFILE_UPDATE' }),
    );
  });
});
