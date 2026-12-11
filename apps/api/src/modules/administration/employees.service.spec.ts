import { describe, expect, it, vi } from 'vitest';
import {
  EmployeeStatus,
  UserRole,
  UserStatus,
} from '../../generated/prisma/client.js';
import { EmployeesService } from './employees.service.js';

const manager = { id: 'manager-user', role: UserRole.MANAGER, branchIds: ['branch-1'] };
const admin = { id: 'admin-user', role: UserRole.ADMIN, branchIds: [] };

function serviceWithMocks(
  targetRole: UserRole,
  targetUserId = 'operator-user',
) {
  const employee = {
    id: 'employee-1',
    userId: targetUserId,
    status: EmployeeStatus.ACTIVE,
    user: { id: targetUserId, role: targetRole },
    branchMemberships: [{ branchId: 'branch-1' }],
  };

  const prisma = {
    employee: {
      findUnique: vi.fn().mockResolvedValue(employee),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue({
        id: 'employee-new',
        user: { id: 'new-user', email: 'new@listro.test', role: UserRole.OPERATOR },
      }),
      update: vi.fn().mockResolvedValue({ ...employee, user: { ...employee.user, status: UserStatus.INACTIVE } }),
    },
    branch: { count: vi.fn().mockResolvedValue(1) },
    branchEmployee: {
      deleteMany: vi.fn().mockResolvedValue({}),
      createMany: vi.fn().mockResolvedValue({}),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({}),
    },
    refreshToken: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    $transaction: vi.fn(async (arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => unknown)(prisma),
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue({}) };
  const service = new EmployeesService(prisma as never, audit as never);
  return { service, prisma, audit, employee };
}

describe('EmployeesService manager permissions', () => {
  it('lets a manager create an operator for their branch', async () => {
    const { service, prisma } = serviceWithMocks(UserRole.OPERATOR);
    prisma.employee.findUnique.mockResolvedValue(null);

    await service.create(
      {
        firstName: 'New',
        lastName: 'Operator',
        email: 'new@listro.test',
        password: 'password-123',
        role: 'OPERATOR',
        employeeCode: 'OP-001',
        branchIds: ['branch-1'],
      },
      manager,
    );

    expect(prisma.employee.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          branchMemberships: { create: [{ branchId: 'branch-1' }] },
        }),
      }),
    );
  });

  it('prevents a manager from creating another manager', async () => {
    const { service } = serviceWithMocks(UserRole.OPERATOR);

    await expect(
      service.create(
        {
          firstName: 'New',
          email: 'new@listro.test',
          password: 'password-123',
          role: 'MANAGER',
          employeeCode: 'MG-001',
          branchIds: ['branch-1'],
        },
        manager,
      ),
    ).rejects.toThrow('only create operator or delivery accounts');
  });

  it('prevents a manager from creating accounts outside their branches', async () => {
    const { service } = serviceWithMocks(UserRole.OPERATOR);

    await expect(
      service.create(
        {
          firstName: 'New',
          email: 'new@listro.test',
          password: 'password-123',
          role: 'DELIVERY',
          employeeCode: 'DL-001',
          branchIds: ['branch-2'],
        },
        manager,
      ),
    ).rejects.toThrow('own branches');
  });

  it('limits manager employee lists to their branch scope', async () => {
    const { service, prisma } = serviceWithMocks(UserRole.OPERATOR);

    await service.findAll({ page: 1, limit: 20 }, manager);

    expect(prisma.employee.findMany.mock.calls[0][0].where).toMatchObject({
      branchMemberships: { some: { branchId: { in: ['branch-1'] } } },
    });
  });

  it('scopes admin employee lists to the selected branch', async () => {
    const { service, prisma } = serviceWithMocks(UserRole.OPERATOR);

    await service.findAll(
      { page: 1, limit: 20 },
      { ...admin, branchIds: ['branch-2'] },
    );

    expect(prisma.employee.findMany.mock.calls[0][0].where).toMatchObject({
      branchMemberships: { some: { branchId: { in: ['branch-2'] } } },
    });
  });

  it('does not filter admin employee lists when all branches are selected', async () => {
    const { service, prisma } = serviceWithMocks(UserRole.OPERATOR);

    await service.findAll({ page: 1, limit: 20 }, admin);

    expect(prisma.employee.findMany.mock.calls[0][0].where).not.toHaveProperty(
      'branchMemberships',
    );
  });

  it('lets a manager deactivate an operator', async () => {
    const { service, prisma } = serviceWithMocks(UserRole.OPERATOR);

    await service.update(
      'employee-1',
      { status: EmployeeStatus.INACTIVE, userStatus: UserStatus.INACTIVE },
      manager,
    );

    expect(prisma.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: EmployeeStatus.INACTIVE,
          user: { update: { status: UserStatus.INACTIVE, role: undefined } },
        }),
      }),
    );
  });

  it('prevents a manager from managing another manager', async () => {
    const { service } = serviceWithMocks(UserRole.MANAGER, 'other-manager');

    await expect(
      service.update('employee-1', { status: EmployeeStatus.INACTIVE }, manager),
    ).rejects.toThrow('Managers can only manage operators');
  });

  it('prevents a manager from managing an admin', async () => {
    const { service } = serviceWithMocks(UserRole.ADMIN);

    await expect(
      service.update('employee-1', { status: EmployeeStatus.INACTIVE }, manager),
    ).rejects.toThrow('Managers cannot manage admin accounts');
  });

  it('prevents a manager from deactivating their own account', async () => {
    const { service } = serviceWithMocks(UserRole.MANAGER, 'manager-user');

    await expect(
      service.update(
        'employee-1',
        { status: EmployeeStatus.INACTIVE, userStatus: UserStatus.INACTIVE },
        manager,
      ),
    ).rejects.toThrow('cannot deactivate your own account');
  });

  it('lets a manager reset an operator password and revoke sessions', async () => {
    const { service, prisma, audit } = serviceWithMocks(UserRole.OPERATOR);

    await expect(
      service.resetPassword('employee-1', 'new-password-123', manager),
    ).resolves.toEqual({ success: true });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'operator-user' },
        data: { passwordHash: expect.stringMatching(/^scrypt\$/) },
      }),
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'operator-user', revokedAt: null }),
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'EMPLOYEE_PASSWORD_RESET' }),
    );
  });

  it('lets an admin reset any employee password', async () => {
    const { service } = serviceWithMocks(UserRole.MANAGER, 'other-manager');

    await expect(
      service.resetPassword('employee-1', 'new-password-123', admin),
    ).resolves.toEqual({ success: true });
  });
});
