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

function registrationSetup(status = 'ACTIVE') {
  const prisma = {
    branch: {
      findUnique: vi.fn().mockResolvedValue({ id: 'branch-1', status }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({
        id: userId,
        firstName: 'Dawa',
        email: 'dawa@example.com',
        role: 'CUSTOMER',
        customer: { id: 'customer-1', preferredBranchId: 'branch-1' },
      }),
    },
    customer: {
      update: vi.fn().mockResolvedValue({
        id: 'customer-1',
        preferredBranchId: 'branch-1',
      }),
    },
  };
  const tokens = {
    issue: vi.fn().mockResolvedValue({ accessToken: 'token', refreshToken: 'refresh' }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new AuthService(
    prisma as never,
    tokens as never,
    audit as never,
    {} as never,
  );
  return { service, prisma, tokens, audit };
}

const registration = {
  firstName: 'Dawa',
  email: 'dawa@example.com',
  phone: '+251911000123',
  password: 'password-123',
  branchId: 'branch-1',
  acceptedPolicies: true as const,
};

describe('AuthService customer registration', () => {
  it('stores the chosen branch and policy acceptance timestamp', async () => {
    const { service, prisma } = registrationSetup();

    const result = await service.register(registration);

    expect(prisma.branch.findUnique).toHaveBeenCalledWith({
      where: { id: 'branch-1' },
      select: { id: true, status: true },
    });
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customer: {
            create: {
              preferredBranchId: 'branch-1',
              acceptedPoliciesAt: expect.any(Date),
            },
          },
        }),
      }),
    );
    expect(result.user.customer).toEqual(
      expect.objectContaining({ preferredBranchId: 'branch-1' }),
    );
  });

  it('rejects registration when the chosen branch is not active', async () => {
    const { service, prisma } = registrationSetup('INACTIVE');

    await expect(service.register(registration)).rejects.toThrow(
      'Choose an active cleaning branch',
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('returns a clear conflict when the phone number is already registered', async () => {
    const { service, prisma } = registrationSetup();
    prisma.user.findFirst.mockResolvedValue({ id: 'another-user' });

    await expect(service.register(registration)).rejects.toThrow(
      'Phone number is already registered',
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe('AuthService.updatePreferredBranch', () => {
  it('updates only the signed-in customer’s branch and records an audit event', async () => {
    const { service, prisma, audit } = registrationSetup();
    prisma.user.findUnique.mockResolvedValue({ customer: { id: 'customer-1' } });

    await expect(
      service.updatePreferredBranch(userId, { branchId: 'branch-1' }),
    ).resolves.toEqual(
      expect.objectContaining({ preferredBranchId: 'branch-1' }),
    );

    expect(prisma.customer.update).toHaveBeenCalledWith({
      where: { id: 'customer-1' },
      data: { preferredBranchId: 'branch-1' },
      select: { id: true, preferredBranchId: true },
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_PREFERRED_BRANCH_UPDATE' }),
    );
  });
});
