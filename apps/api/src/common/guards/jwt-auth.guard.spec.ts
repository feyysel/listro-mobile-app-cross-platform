import type { ExecutionContext, Reflector } from '@nestjs/core';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

function setup(role: UserRole) {
  const request: {
    headers: Record<string, string>;
    user?: {
      role: UserRole;
      branchIds?: string[];
      activeBranchId?: string | null;
      allBranches?: boolean;
    };
  } = {
    headers: {
      authorization: 'Bearer access-token',
      'x-branch-id': 'branch-2',
    },
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(false),
  } as unknown as Reflector;
  const jwtService = {
    verifyAsync: vi
      .fn()
      .mockResolvedValue({ sub: 'user-1', email: 'user@listro.test', role, type: 'access' }),
  } as unknown as JwtService;
  const configService = {
    getOrThrow: vi.fn().mockReturnValue('secret'),
  } as unknown as ConfigService;
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'user-1',
        email: 'user@listro.test',
        firstName: 'Test',
        lastName: 'User',
        role,
        status: 'ACTIVE',
        customer: null,
        employee: {
          id: 'employee-1',
          branchMemberships: [{ branchId: 'branch-1' }, { branchId: 'branch-2' }],
        },
      }),
    },
    branch: {
      findUnique: vi.fn().mockResolvedValue({ id: 'branch-2' }),
    },
  } as unknown as PrismaService;

  return {
    guard: new JwtAuthGuard(reflector, jwtService, configService, prisma),
    context,
    request,
  };
}

describe('JwtAuthGuard branch scope', () => {
  it('allows an admin to focus a selected branch', async () => {
    const { guard, context, request } = setup(UserRole.ADMIN);

    await guard.canActivate(context);

    expect(request.user).toMatchObject({
      branchIds: ['branch-2'],
      activeBranchId: 'branch-2',
      allBranches: false,
    });
  });

  it('ignores branch selection headers for managers', async () => {
    const { guard, context, request } = setup(UserRole.MANAGER);

    await guard.canActivate(context);

    expect(request.user).toMatchObject({
      branchIds: ['branch-1', 'branch-2'],
      activeBranchId: null,
      allBranches: false,
    });
  });

  it('keeps operators within their assigned branches', async () => {
    const { guard, context, request } = setup(UserRole.OPERATOR);

    await guard.canActivate(context);

    expect(request.user).toMatchObject({
      branchIds: ['branch-1', 'branch-2'],
      activeBranchId: null,
      allBranches: false,
    });
  });
});
