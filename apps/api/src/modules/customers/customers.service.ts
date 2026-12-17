import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserRole, UserStatus } from '../../generated/prisma/client.js';
import { hashPassword } from '../../common/password.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { pageMeta, skipTake } from '../../common/pagination.js';

interface CustomerCreateInput {
  firstName: string;
  lastName?: string | null;
  email: string;
  phone?: string | null;
  password: string;
  notes?: string | null;
  dateOfBirth?: string | null;
}

interface CustomerAdminUpdateInput {
  firstName?: string;
  lastName?: string | null;
  phone?: string | null;
  status?: UserStatus;
  notes?: string | null;
  dateOfBirth?: string | null;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
        customer: {
          include: {
            _count: { select: { orders: true, addresses: true, shoes: true } },
          },
        },
      },
    });
    if (!user?.customer) throw new NotFoundException('Customer profile not found');
    return user;
  }

  async findAll(options: { search?: string; status?: UserStatus; page?: number; limit?: number }) {
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const userFilter = {
      ...(options.search
        ? {
            OR: [
              { firstName: { contains: options.search, mode: 'insensitive' as const } },
              { lastName: { contains: options.search, mode: 'insensitive' as const } },
              { email: { contains: options.search, mode: 'insensitive' as const } },
              { phone: { contains: options.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(options.status ? { status: options.status } : {}),
    };
    const where = Object.keys(userFilter).length ? { user: userFilter } : {};
    const [customers, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              status: true,
              createdAt: true,
            },
          },
          orders: { select: { totalAmount: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...skipTake(page, limit),
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      items: customers.map((customer) => ({
        ...customer.user,
        id: customer.id,
        userId: customer.user.id,
        notes: customer.notes,
        dateOfBirth: customer.dateOfBirth,
        orders: customer.orders.length,
        lifetimeValue: customer.orders.reduce(
          (sum, order) => sum + Number(order.totalAmount),
          0,
        ),
        activeOrders: customer.orders.filter(
          (order) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.status),
        ).length,
      })),
      meta: pageMeta(total, page, limit),
    };
  }

  async create(input: CustomerCreateInput, actorUserId: string) {
    const email = input.email.trim().toLowerCase();
    await this.assertContactAvailable(email, input.phone);
    const passwordHash = await hashPassword(input.password);

    const user = await this.prisma.user.create({
      data: {
        firstName: input.firstName,
        lastName: input.lastName ?? null,
        email,
        phone: input.phone || null,
        passwordHash,
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        customer: {
          create: {
            notes: input.notes ?? null,
            dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
          },
        },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        customer: { select: { id: true } },
      },
    });

    await this.auditService.record({
      actorUserId,
      action: 'CUSTOMER_CREATE',
      entityType: 'Customer',
      entityId: user.customer?.id,
      description: 'Customer account created by staff',
      metadata: { email },
    });

    return user;
  }

  async update(
    userId: string,
    input: {
      firstName?: string;
      lastName?: string | null;
      phone?: string | null;
      notes?: string | null;
      dateOfBirth?: string | null;
    },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { customer: { select: { id: true } } },
    });
    if (!user?.customer) throw new NotFoundException('Customer profile not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const account = await tx.user.update({
        where: { id: userId },
        data: {
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          role: true,
        },
      });
      await tx.customer.update({
        where: { id: user.customer!.id },
        data: {
          notes: input.notes,
          dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : input.dateOfBirth === null ? null : undefined,
        },
      });
      return account;
    });

    await this.auditService.record({
      actorUserId: userId,
      action: 'CUSTOMER_PROFILE_UPDATE',
      entityType: 'Customer',
      entityId: user.customer.id,
      description: 'Customer profile updated',
    });

    return updated;
  }

  async updateByAdmin(
    customerId: string,
    input: CustomerAdminUpdateInput,
    actorUserId: string,
  ) {
    const customer = await this.customerForManagement(customerId);
    if (input.phone !== undefined) {
      await this.assertContactAvailable(undefined, input.phone, customer.user.id);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const account = await tx.user.update({
        where: { id: customer.user.id },
        data: {
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          status: true,
        },
      });
      await tx.customer.update({
        where: { id: customerId },
        data: {
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.dateOfBirth !== undefined
            ? { dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null }
            : {}),
        },
      });
      return account;
    });

    if (input.status && input.status !== UserStatus.ACTIVE) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: customer.user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.auditService.record({
      actorUserId,
      action: 'CUSTOMER_ADMIN_UPDATE',
      entityType: 'Customer',
      entityId: customerId,
      description: 'Customer account updated by staff',
      metadata: { status: input.status },
    });

    return { ...updated, customerId };
  }

  async resetPassword(customerId: string, password: string, actorUserId: string) {
    const customer = await this.customerForManagement(customerId);
    const passwordHash = await hashPassword(password);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: customer.user.id },
        data: { passwordHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: customer.user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditService.record({
      actorUserId,
      action: 'CUSTOMER_PASSWORD_RESET',
      entityType: 'Customer',
      entityId: customerId,
      description: 'Customer password reset by staff',
      metadata: { userId: customer.user.id },
    });
    return { success: true };
  }

  async notify(
    customerId: string,
    input: { title: string; message: string },
    actorUserId: string,
  ) {
    const customer = await this.customerForManagement(customerId);
    const notification = await this.notificationsService.notify({
      userId: customer.user.id,
      type: 'admin.message',
      title: input.title,
      message: input.message,
      data: { customerId },
    });

    await this.auditService.record({
      actorUserId,
      action: 'CUSTOMER_NOTIFY',
      entityType: 'Customer',
      entityId: customerId,
      description: 'Customer notified by staff',
      metadata: { title: input.title },
    });
    return notification;
  }

  async remove(customerId: string, actorUserId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        user: { select: { id: true, email: true } },
        _count: { select: { orders: true } },
      },
    });
    if (!customer) throw new NotFoundException('Customer profile not found');
    if (customer._count.orders > 0) {
      throw new BadRequestException(
        'Customers with order history cannot be deleted. Deactivate the account instead.',
      );
    }

    await this.prisma.user.delete({ where: { id: customer.user.id } });
    await this.auditService.record({
      actorUserId,
      action: 'CUSTOMER_DELETE',
      entityType: 'Customer',
      entityId: customerId,
      description: 'Customer account deleted by staff',
      metadata: { email: customer.user.email },
    });
    return { success: true };
  }

  private async customerForManagement(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        user: { select: { id: true, email: true, role: true, status: true } },
      },
    });
    if (!customer) throw new NotFoundException('Customer profile not found');
    return customer;
  }

  private async assertContactAvailable(
    email?: string,
    phone?: string | null,
    excludeUserId?: string,
  ) {
    const or = [
      ...(email ? [{ email }] : []),
      ...(phone ? [{ phone }] : []),
    ];
    if (or.length === 0) return;

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: or,
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      },
      select: { email: true, phone: true },
    });
    if (!existing) return;
    if (email && existing.email === email) {
      throw new ConflictException('Email is already registered');
    }
    throw new ConflictException('Phone number is already registered');
  }
}
