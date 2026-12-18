import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DeliveryStatus,
  EmployeeStatus,
  UserRole,
  UserStatus,
  WashingStatus,
} from '../../generated/prisma/client.js';
import { hashPassword } from '../../common/password.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

export interface EmployeeInput {
  firstName: string;
  lastName?: string | null;
  email: string;
  phone?: string | null;
  password: string;
  role: 'DELIVERY' | 'OPERATOR' | 'MANAGER' | 'ADMIN';
  employeeCode: string;
  branchIds?: string[];
  notes?: string | null;
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(options: {
    role?: UserRole;
    status?: UserStatus;
    search?: string;
    branchId?: string;
    page: number;
    limit: number;
  }, actor: Pick<AuthenticatedUser, 'role' | 'branchIds'>) {
    const userFilter = {
      ...(options.role ? { role: options.role } : {}),
      ...(options.status ? { status: options.status } : {}),
      ...(options.search
        ? {
            OR: [
              { firstName: { contains: options.search, mode: 'insensitive' as const } },
              { lastName: { contains: options.search, mode: 'insensitive' as const } },
              { email: { contains: options.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    let branchIds = options.branchId ? [options.branchId] : undefined;
    const scope = actor.branchIds ?? [];
    if (scope.length > 0) {
      branchIds = branchIds
        ? branchIds.filter((branchId) => scope.includes(branchId))
        : scope;
    } else if (actor.role !== UserRole.ADMIN) {
      branchIds = [];
    }
    if (branchIds !== undefined && branchIds.length === 0) {
      return {
        items: [],
        meta: { page: options.page, limit: options.limit, total: 0, pages: 0 },
      };
    }

    const where = {
      ...(Object.keys(userFilter).length > 0 ? { user: userFilter } : {}),
      ...(branchIds
        ? { branchMemberships: { some: { branchId: { in: branchIds } } } }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              role: true,
              status: true,
              lastLoginAt: true,
            },
          },
          branchMemberships: { include: { branch: { select: { id: true, name: true, code: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (options.page - 1) * options.limit,
        take: options.limit,
      }),
      this.prisma.employee.count({ where }),
    ]);

    const employeeIds = items.map((item) => item.id);
    const activeDeliveryCounts = employeeIds.length
      ? await this.prisma.delivery.groupBy({
          by: ['employeeId'],
          where: {
            employeeId: { in: employeeIds },
            status: { in: [DeliveryStatus.ASSIGNED, DeliveryStatus.IN_PROGRESS] },
          },
          _count: { _all: true },
        })
      : [];
    const activeTaskCounts = employeeIds.length
      ? await this.prisma.washingTask.groupBy({
          by: ['operatorId'],
          where: {
            operatorId: { in: employeeIds },
            status: { in: [WashingStatus.ASSIGNED, WashingStatus.IN_PROGRESS] },
          },
          _count: { _all: true },
        })
      : [];

    const deliveryCountMap = new Map(
      activeDeliveryCounts
        .filter((row) => row.employeeId)
        .map((row) => [row.employeeId as string, row._count._all]),
    );
    const taskCountMap = new Map(
      activeTaskCounts
        .filter((row) => row.operatorId)
        .map((row) => [row.operatorId as string, row._count._all]),
    );

    return {
      items: items.map((item) => ({
        ...item,
        activeDeliveriesCount: deliveryCountMap.get(item.id) ?? 0,
        activeTasksCount: taskCountMap.get(item.id) ?? 0,
        isFree:
          item.user.role === UserRole.DELIVERY
            ? (deliveryCountMap.get(item.id) ?? 0) === 0
            : item.user.role === UserRole.OPERATOR
              ? (taskCountMap.get(item.id) ?? 0) === 0
              : true,
      })),
      meta: {
        page: options.page,
        limit: options.limit,
        total,
        pages: Math.ceil(total / options.limit),
      },
    };
  }

  async create(
    input: EmployeeInput,
    actor: Pick<AuthenticatedUser, 'id' | 'role' | 'branchIds'>,
  ) {
    const role = input.role as UserRole;
    const branchIds = [
      ...new Set(input.branchIds?.length ? input.branchIds : actor.role === UserRole.MANAGER ? actor.branchIds ?? [] : []),
    ];

    if (actor.role === UserRole.MANAGER) {
      if (role !== UserRole.OPERATOR && role !== UserRole.DELIVERY) {
        throw new ForbiddenException(
          'Managers can only create operator or delivery accounts',
        );
      }
      const scope = actor.branchIds ?? [];
      if (branchIds.length === 0) {
        throw new BadRequestException('Assign the new account to a branch');
      }
      if (branchIds.some((branchId) => !scope.includes(branchId))) {
        throw new ForbiddenException(
          'Managers can only create accounts for their own branches',
        );
      }
    } else if (role !== UserRole.ADMIN && branchIds.length === 0) {
      throw new BadRequestException('Assign the new account to a branch');
    }

    if (branchIds.length > 0) {
      const found = await this.prisma.branch.count({
        where: { id: { in: branchIds } },
      });
      if (found !== branchIds.length) {
        throw new BadRequestException('One or more branches were not found');
      }
    }

    const email = input.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) throw new ConflictException('Email is already registered');

    const existingCode = await this.prisma.employee.findUnique({
      where: { employeeCode: input.employeeCode },
    });
    if (existingCode) throw new ConflictException('Employee code already exists');

    const passwordHash = await hashPassword(input.password);
    const employee = await this.prisma.employee.create({
      data: {
        employeeCode: input.employeeCode,
        notes: input.notes,
        status: EmployeeStatus.ACTIVE,
        user: {
          create: {
            firstName: input.firstName,
            lastName: input.lastName,
            email,
            phone: input.phone,
            passwordHash,
            role,
            status: UserStatus.ACTIVE,
          },
        },
        branchMemberships: {
          create: branchIds.map((branchId) => ({ branchId })),
        },
      },
      include: { user: { select: { id: true, email: true, role: true } } },
    });

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'EMPLOYEE_CREATE',
      entityType: 'Employee',
      entityId: employee.id,
      description: 'Employee account created',
      metadata: { role: input.role, email, branchIds },
    });
    return employee;
  }

  async update(
    id: string,
    input: {
      status?: EmployeeStatus;
      userStatus?: UserStatus;
      role?: UserRole;
      branchIds?: string[];
      notes?: string | null;
    },
    actor: Pick<AuthenticatedUser, 'id' | 'role' | 'branchIds'>,
  ) {
    const employee = await this.employeeForManagement(id);
    this.assertCanManage(employee, actor);

    if (actor.role === UserRole.MANAGER) {
      const isSelf = employee.user.id === actor.id;
      if (input.branchIds !== undefined) {
        const scope = actor.branchIds ?? [];
        if (input.branchIds.length === 0) {
          throw new BadRequestException('Assign the account to at least one branch');
        }
        if (input.branchIds.some((branchId) => !scope.includes(branchId))) {
          throw new ForbiddenException(
            'Managers can only assign accounts to their own branches',
          );
        }
      }
      if (
        input.role &&
        !isSelf &&
        input.role !== UserRole.OPERATOR &&
        input.role !== UserRole.DELIVERY
      ) {
        throw new ForbiddenException(
          'Managers can only assign operator or delivery roles',
        );
      }
      if (input.role && isSelf) {
        throw new ForbiddenException('Managers cannot change their own role');
      }
      if (
        isSelf &&
        ((input.status && input.status !== EmployeeStatus.ACTIVE) ||
          (input.userStatus && input.userStatus !== UserStatus.ACTIVE))
      ) {
        throw new BadRequestException('You cannot deactivate your own account');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.branchIds) {
        await tx.branchEmployee.deleteMany({ where: { employeeId: id } });
        await tx.branchEmployee.createMany({
          data: input.branchIds.map((branchId) => ({ employeeId: id, branchId })),
        });
      }

      return tx.employee.update({
        where: { id },
        data: {
          status: input.status,
          notes: input.notes,
          user: {
            update: {
              status: input.userStatus,
              role: input.role,
            },
          },
        },
        include: { user: { select: { id: true, firstName: true, email: true, role: true, status: true } } },
      });
    });

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'EMPLOYEE_UPDATE',
      entityType: 'Employee',
      entityId: id,
      description: 'Employee account updated',
      metadata: input as Record<string, unknown>,
    });
    return updated;
  }

  async resetPassword(
    id: string,
    password: string,
    actor: Pick<AuthenticatedUser, 'id' | 'role' | 'branchIds'>,
  ) {
    const employee = await this.employeeForManagement(id);
    this.assertCanManage(employee, actor);

    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: employee.user.id },
        data: { passwordHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: employee.user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'EMPLOYEE_PASSWORD_RESET',
      entityType: 'Employee',
      entityId: id,
      description: 'Employee password reset by staff',
      metadata: { userId: employee.user.id },
    });
    return { success: true };
  }

  private async employeeForManagement(id: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, role: true } },
        branchMemberships: { select: { branchId: true } },
      },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    return employee;
  }

  private assertCanManage(
    employee: {
      user: { id: string; role: UserRole };
      branchMemberships?: Array<{ branchId: string }>;
    },
    actor: Pick<AuthenticatedUser, 'id' | 'role' | 'branchIds'>,
  ) {
    if (actor.role === UserRole.ADMIN) return;
    if (actor.role !== UserRole.MANAGER) {
      throw new ForbiddenException('You cannot manage this account');
    }
    if (employee.user.role === UserRole.ADMIN) {
      throw new ForbiddenException('Managers cannot manage admin accounts');
    }
    if (employee.user.id === actor.id) return;
    if (
      employee.user.role !== UserRole.OPERATOR &&
      employee.user.role !== UserRole.DELIVERY
    ) {
      throw new ForbiddenException(
        'Managers can only manage operators, delivery partners and their own account',
      );
    }
    const scope = actor.branchIds ?? [];
    if (
      !employee.branchMemberships?.some((membership) =>
        scope.includes(membership.branchId),
      )
    ) {
      throw new ForbiddenException(
        'Managers can only manage employees in their own branches',
      );
    }
  }
}
