import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DeliveryStatus,
  DeliveryType,
  OrderStatus,
  PaymentStatus,
  UserRole,
  WashingStatus,
} from '../../generated/prisma/client.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { assertDeliveryTransition } from '../../common/delivery-transitions.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { OrdersService } from '../orders/orders.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const staff = (user: AuthenticatedUser) =>
  user.role !== UserRole.CUSTOMER && user.role !== UserRole.DELIVERY;

function deliveryStatusWhere(status?: DeliveryStatus, activeOnly?: boolean) {
  if (status) return { status };
  if (activeOnly) {
    const recentCompletedAfter = new Date(Date.now() - 15 * 60 * 1000);
    return {
      OR: [
        { status: { in: [DeliveryStatus.PENDING, DeliveryStatus.ASSIGNED, DeliveryStatus.IN_PROGRESS] } },
        { status: DeliveryStatus.COMPLETED, completedAt: { gte: recentCompletedAfter } },
      ],
    };
  }
  return {};
}

function taskStatusWhere(status?: WashingStatus, activeOnly?: boolean) {
  if (status) return { status };
  if (activeOnly) {
    return {
      status: { notIn: [WashingStatus.COMPLETED, WashingStatus.CANCELLED] },
    };
  }
  return {};
}

function createdAtFilter(from?: string, to?: string) {
  if (!from && !to) return {};
  return {
    createdAt: {
      ...(from ? { gte: new Date(from) } : {}),
      ...(to ? { lte: new Date(to) } : {}),
    },
  };
}

@Injectable()
export class OperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ordersService: OrdersService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private async employeeUser(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { user: { select: { id: true, firstName: true, lastName: true } } },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    return employee;
  }

  private async notifyEmployee(employeeId: string, payload: { title: string; message: string; type: string; data?: Record<string, unknown> }) {
    const employee = await this.employeeUser(employeeId);
    await this.notificationsService.notify({ userId: employee.user.id, ...payload });
  }

  private async notifyRoles(
    roles: UserRole[],
    payload: { title: string; message: string; type: string; data?: Record<string, unknown> },
    excludeUserIds: string[] = [],
  ) {
    const users = await this.prisma.user.findMany({
      where: { role: { in: roles }, status: 'ACTIVE' },
      select: { id: true },
    });
    await this.notificationsService.notifyMany(
      users.map((user) => user.id).filter((id) => !excludeUserIds.includes(id)),
      payload,
    );
  }

  private async notifyCustomer(
    orderId: string,
    payload: { title: string; message: string; type: string; data?: Record<string, unknown> },
  ) {
    const customer = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { customer: { select: { userId: true } } },
    });
    if (customer) {
      await this.notificationsService.notify({ userId: customer.customer.userId, ...payload });
    }
  }

  private async assertFullyPaid(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { totalAmount: true, bookingCode: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    const paid = await this.prisma.payment.aggregate({
      where: { orderId, status: PaymentStatus.COMPLETED },
      _sum: { amount: true },
    });
    if (Number(paid._sum.amount ?? 0) + 0.001 < Number(order.totalAmount)) {
      throw new BadRequestException(
        `The remaining balance for order ${order.bookingCode} must be paid before return delivery is completed`,
      );
    }
  }

  private async notifyReturnAssigned(orderId: string, deliveryId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { bookingCode: true, totalAmount: true, currency: true },
    });
    if (!order) return;

    const paid = await this.prisma.payment.aggregate({
      where: { orderId, status: PaymentStatus.COMPLETED },
      _sum: { amount: true },
    });
    const outstanding = Math.max(
      0,
      Number(order.totalAmount) - Number(paid._sum.amount ?? 0),
    );
    const requiresPayment = outstanding > 0.001;

    await this.notifyCustomer(orderId, {
      type: 'delivery.return_assigned',
      title: 'Your shoes are on the way',
      message: requiresPayment
        ? `A delivery partner is bringing order ${order.bookingCode} back to you. Please pay the remaining ${order.currency} ${outstanding.toFixed(2)} final balance in the app to avoid a delay at handover.`
        : `A delivery partner is bringing order ${order.bookingCode} back to you.`,
      data: {
        deliveryId,
        orderId,
        requiresPayment,
        outstanding,
        currency: order.currency,
        paymentKind: 'FINAL',
        action: requiresPayment ? 'PAY_FINAL_BALANCE' : 'TRACK_DELIVERY',
      },
    });
  }

  async myDeliveries(
    user: AuthenticatedUser,
    options: {
      status?: DeliveryStatus;
      page?: number;
      limit?: number;
      from?: string;
      to?: string;
      activeOnly?: boolean;
    } = {},
  ) {
    if (!user.employeeId) throw new ForbiddenException('Employee profile required');
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const where = {
      employeeId: user.employeeId,
      ...deliveryStatusWhere(options.status, options.activeOnly),
      ...createdAtFilter(options.from, options.to),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.delivery.findMany({
        where,
        include: {
          order: {
            select: {
              id: true,
              bookingCode: true,
              status: true,
              customerNotes: true,
              totalAmount: true,
              customer: {
                select: {
                  user: { select: { firstName: true, lastName: true, phone: true } },
                },
              },
            },
          },
          address: true,
          branch: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.delivery.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async centerDeliveries(
    user: AuthenticatedUser,
    options: {
      status?: DeliveryStatus;
      page?: number;
      limit?: number;
      from?: string;
      to?: string;
      activeOnly?: boolean;
    } = {},
  ) {
    const branchWhere = user.branchIds?.length
      ? { branchId: { in: user.branchIds } }
      : user.role === UserRole.ADMIN
        ? {}
        : null;
    if (!branchWhere) return { items: [], meta: { page: options.page ?? 1, limit: options.limit ?? 10, total: 0, pages: 1 } };
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const where = {
      ...branchWhere,
      ...deliveryStatusWhere(options.status, options.activeOnly),
      ...createdAtFilter(options.from, options.to),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.delivery.findMany({
        where,
        include: {
          order: {
            select: {
              id: true,
              bookingCode: true,
              status: true,
              customerNotes: true,
              totalAmount: true,
              customer: {
                select: {
                  user: { select: { firstName: true, lastName: true, phone: true } },
                },
              },
            },
          },
          address: true,
          employee: { include: { user: { select: { firstName: true, lastName: true } } } },
          branch: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.delivery.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async orderDeliveries(
    orderId: string,
    options: { page?: number; limit?: number } = {},
  ) {
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.delivery.findMany({
        where: { orderId },
        include: {
          employee: { include: { user: { select: { firstName: true, lastName: true } } } },
          address: true,
        },
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.delivery.count({ where: { orderId } }),
    ]);
    return {
      items,
      meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async assignPickup(
    orderId: string,
    employeeId: string,
    actor: AuthenticatedUser,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed orders can be assigned for pickup');
    }
    if (
      actor.branchIds?.length &&
      (!order.branchId || !actor.branchIds.includes(order.branchId))
    ) {
      throw new ForbiddenException('Order is outside your branch scope');
    }

    const delivery = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.delivery.findUnique({
        where: { orderId_type: { orderId, type: DeliveryType.PICKUP } },
      });
      const data = {
        employeeId,
        status: DeliveryStatus.ASSIGNED,
        assignedAt: new Date(),
        addressId: order.pickupAddressId,
        scheduledAt: new Date(),
      };
      const record = existing
        ? await tx.delivery.update({ where: { id: existing.id }, data })
        : await tx.delivery.create({
            data: {
              orderId,
              branchId: order.branchId!,
              type: DeliveryType.PICKUP,
              ...data,
            },
          });
      return record;
    });

    await this.ordersService.transition(
      orderId,
      OrderStatus.DELIVERY_ASSIGNED,
      actor,
      `Pickup assigned to ${employeeId}`,
    );
    await this.auditService.record({
      actorUserId: actor.id,
      action: 'PICKUP_ASSIGNED',
      entityType: 'Delivery',
      entityId: delivery.id,
      description: 'Pickup delivery assigned',
      metadata: { orderId, employeeId },
    });
    await this.notifyEmployee(employeeId, {
      type: 'delivery.assigned',
      title: 'New pickup assignment',
      message: `Pickup assigned for order ${order.bookingCode}.`,
      data: { deliveryId: delivery.id, orderId },
    });
    await this.notifyCustomer(orderId, {
      type: 'delivery.assigned',
      title: 'Pickup assigned',
      message: `A delivery partner has been assigned to collect order ${order.bookingCode}.`,
      data: { deliveryId: delivery.id, orderId },
    });
    return delivery;
  }

  async createReturn(
    orderId: string,
    employeeId: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.READY_FOR_DELIVERY) {
      throw new BadRequestException('Order is not ready for return delivery');
    }
    if (
      actor.branchIds?.length &&
      (!order.branchId || !actor.branchIds.includes(order.branchId))
    ) {
      throw new ForbiddenException('Order is outside your branch scope');
    }

    const delivery = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.delivery.findUnique({
        where: { orderId_type: { orderId, type: DeliveryType.RETURN } },
      });
      const data = {
        employeeId: employeeId ?? null,
        status: employeeId ? DeliveryStatus.ASSIGNED : DeliveryStatus.PENDING,
        assignedAt: employeeId ? new Date() : null,
        addressId: order.returnAddressId ?? order.pickupAddressId,
        scheduledAt: new Date(),
      };
      return existing
        ? tx.delivery.update({ where: { id: existing.id }, data })
        : tx.delivery.create({
            data: {
              orderId,
              branchId: order.branchId!,
              type: DeliveryType.RETURN,
              ...data,
            },
          });
    });

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'RETURN_DELIVERY_CREATED',
      entityType: 'Delivery',
      entityId: delivery.id,
      description: 'Return delivery created',
      metadata: { orderId, employeeId },
    });
    if (employeeId) {
      await this.notifyEmployee(employeeId, {
        type: 'delivery.assigned',
        title: 'New return delivery',
        message: `Return delivery assigned for order ${order.bookingCode}.`,
        data: { deliveryId: delivery.id, orderId },
      });
      await this.notifyReturnAssigned(orderId, delivery.id);
    } else {
      await this.notifyRoles([UserRole.MANAGER, UserRole.ADMIN, UserRole.DELIVERY], {
        type: 'delivery.unassigned',
        title: 'Return delivery needs assignment',
        message: `Order ${order.bookingCode} is ready and has no return delivery partner.`,
        data: { deliveryId: delivery.id, orderId },
      });
      await this.notifyCustomer(orderId, {
        type: 'delivery.assigned',
        title: 'Ready for return',
        message: `Your order ${order.bookingCode} is ready and a return delivery is being arranged.`,
        data: { deliveryId: delivery.id, orderId },
      });
    }
    return delivery;
  }

  async updateDeliveryStatus(
    deliveryId: string,
    status: DeliveryStatus,
    actor: AuthenticatedUser,
    payload: { reason?: string; notes?: string } = {},
  ) {
    if (
      [DeliveryStatus.FAILED, DeliveryStatus.CANCELLED].some((value) => value === status) &&
      !payload.reason
    ) {
      throw new BadRequestException('A reason is required for failed delivery');
    }

    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: { order: true },
    });
    if (!delivery) throw new NotFoundException('Delivery not found');

    if (!staff(actor) && delivery.employeeId !== actor.employeeId) {
      throw new ForbiddenException('This delivery is not assigned to you');
    }
    if (
      actor.branchIds?.length &&
      !actor.branchIds.includes(delivery.branchId)
    ) {
      throw new ForbiddenException('Delivery is outside your branch scope');
    }
    if (delivery.status === DeliveryStatus.COMPLETED) {
      throw new BadRequestException('Delivery is already completed');
    }
    assertDeliveryTransition(delivery.status, status);

    const orderStatus = delivery.order.status;
    if (
      status === DeliveryStatus.IN_PROGRESS &&
      delivery.type === DeliveryType.PICKUP &&
      !([OrderStatus.DELIVERY_ASSIGNED, OrderStatus.PICKUP_IN_PROGRESS] as OrderStatus[]).includes(
        orderStatus,
      )
    ) {
      throw new BadRequestException('Order is not ready for pickup');
    }
    if (
      status === DeliveryStatus.COMPLETED &&
      delivery.type === DeliveryType.PICKUP &&
      !([OrderStatus.PICKUP_IN_PROGRESS, OrderStatus.RECEIVED_AT_CENTER] as OrderStatus[]).includes(
        orderStatus,
      )
    ) {
      throw new BadRequestException('Pickup has not been started');
    }
    if (
      status === DeliveryStatus.IN_PROGRESS &&
      delivery.type === DeliveryType.RETURN &&
      !([OrderStatus.READY_FOR_DELIVERY, OrderStatus.OUT_FOR_DELIVERY] as OrderStatus[]).includes(
        orderStatus,
      )
    ) {
      throw new BadRequestException('Order is not ready for return delivery');
    }
    if (
      status === DeliveryStatus.COMPLETED &&
      delivery.type === DeliveryType.RETURN &&
      !([OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED] as OrderStatus[]).includes(
        orderStatus,
      )
    ) {
      throw new BadRequestException('Return delivery has not been started');
    }
    if (status === DeliveryStatus.COMPLETED && delivery.type === DeliveryType.RETURN) {
      await this.assertFullyPaid(delivery.orderId);
    }

    const updated = await this.prisma.delivery.update({
      where: { id: deliveryId },
      data: {
        status,
        notes: payload.notes,
        failureReason: payload.reason ?? null,
        startedAt:
          status === DeliveryStatus.IN_PROGRESS
            ? (delivery.startedAt ?? new Date())
            : delivery.startedAt,
        completedAt:
          [DeliveryStatus.COMPLETED, DeliveryStatus.FAILED].some((value) => value === status)
            ? new Date()
            : delivery.completedAt,
      },
    });

    if (status === DeliveryStatus.IN_PROGRESS && delivery.type === DeliveryType.PICKUP) {
      if (delivery.order.status === OrderStatus.DELIVERY_ASSIGNED) {
        await this.ordersService.transition(
          delivery.orderId,
          OrderStatus.PICKUP_IN_PROGRESS,
          actor,
          'Pickup started',
        );
      }
    }
    if (status === DeliveryStatus.COMPLETED && delivery.type === DeliveryType.PICKUP) {
      await this.ordersService.transition(
        delivery.orderId,
        OrderStatus.RECEIVED_AT_CENTER,
        actor,
        payload.notes ?? 'Shoes handed over to cleaning center',
      );
    }
    if (status === DeliveryStatus.IN_PROGRESS && delivery.type === DeliveryType.RETURN) {
      if (delivery.order.status === OrderStatus.READY_FOR_DELIVERY) {
        await this.ordersService.transition(
          delivery.orderId,
          OrderStatus.OUT_FOR_DELIVERY,
          actor,
          'Return delivery started',
        );
      }
    }
    if (status === DeliveryStatus.COMPLETED && delivery.type === DeliveryType.RETURN) {
      await this.ordersService.transition(
        delivery.orderId,
        OrderStatus.DELIVERED,
        actor,
        payload.notes ?? 'Shoes returned to customer',
      );
    }

    const statusData = {
      deliveryId,
      orderId: delivery.orderId,
      status,
    };
    if (status === DeliveryStatus.IN_PROGRESS && delivery.type === DeliveryType.PICKUP) {
      await this.notifyRoles([UserRole.MANAGER, UserRole.ADMIN], {
        type: 'delivery.status',
        title: 'Pickup started',
        message: `Pickup is in progress for order ${delivery.order.bookingCode}.`,
        data: statusData,
      });
    }
    if (status === DeliveryStatus.COMPLETED && delivery.type === DeliveryType.PICKUP) {
      await this.notifyRoles([UserRole.OPERATOR, UserRole.MANAGER, UserRole.ADMIN], {
        type: 'delivery.status',
        title: 'Shoes arrived at the center',
        message: `Order ${delivery.order.bookingCode} is ready to be assigned for cleaning.`,
        data: statusData,
      });
    }
    if (status === DeliveryStatus.IN_PROGRESS && delivery.type === DeliveryType.RETURN) {
      await this.notifyRoles([UserRole.MANAGER, UserRole.ADMIN], {
        type: 'delivery.status',
        title: 'Return delivery started',
        message: `Order ${delivery.order.bookingCode} is out for delivery.`,
        data: statusData,
      });
    }
    if (status === DeliveryStatus.COMPLETED && delivery.type === DeliveryType.RETURN) {
      await this.notifyRoles([UserRole.MANAGER, UserRole.ADMIN], {
        type: 'delivery.status',
        title: 'Order delivered',
        message: `Order ${delivery.order.bookingCode} was delivered to the customer.`,
        data: statusData,
      });
      await this.notifyCustomer(delivery.orderId, {
        type: 'order.delivered',
        title: 'Your cleaned order arrived',
        message: `Order ${delivery.order.bookingCode} was delivered. Please rate your service in the app.`,
        data: { ...statusData, canRate: true },
      });
    }

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'DELIVERY_STATUS_CHANGE',
      entityType: 'Delivery',
      entityId: deliveryId,
      description: `${delivery.status} -> ${status}`,
      metadata: { reason: payload.reason, orderId: delivery.orderId },
    });

    return updated;
  }

  async reassignDelivery(
    deliveryId: string,
    employeeId: string,
    actor: AuthenticatedUser,
    reason: string,
  ) {
    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: { order: { select: { status: true } } },
    });
    if (!delivery) throw new NotFoundException('Delivery not found');
    if (
      delivery.type === DeliveryType.RETURN &&
      delivery.order.status !== OrderStatus.READY_FOR_DELIVERY &&
      delivery.order.status !== OrderStatus.OUT_FOR_DELIVERY
    ) {
      throw new BadRequestException(
        'Return delivery can only be assigned after cleaning is completed and the order is ready',
      );
    }
    await this.employeeUser(employeeId);

    const updated = await this.prisma.delivery.update({
      where: { id: deliveryId },
      data: {
        employeeId,
        status: DeliveryStatus.ASSIGNED,
        assignedAt: new Date(),
        notes: reason,
      },
    });
    await this.auditService.record({
      actorUserId: actor.id,
      action: 'DELIVERY_REASSIGNED',
      entityType: 'Delivery',
      entityId: deliveryId,
      description: 'Delivery reassigned',
      metadata: { previousEmployeeId: delivery.employeeId, employeeId, reason },
    });
    await this.notifyEmployee(employeeId, {
      type: 'delivery.assigned',
      title: 'Delivery reassigned to you',
      message: `${delivery.type} delivery reassigned for order ${delivery.orderId}.`,
      data: { deliveryId, orderId: delivery.orderId },
    });
    if (delivery.type === DeliveryType.RETURN) {
      await this.notifyReturnAssigned(delivery.orderId, deliveryId);
    }
    return updated;
  }

  async myTasks(
    user: AuthenticatedUser,
    options: {
      status?: WashingStatus;
      page?: number;
      limit?: number;
      from?: string;
      to?: string;
      activeOnly?: boolean;
    } = {},
  ) {
    if (!user.employeeId) throw new ForbiddenException('Employee profile required');
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const where = {
      operatorId: user.employeeId,
      ...taskStatusWhere(options.status, options.activeOnly),
      ...createdAtFilter(options.from, options.to),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.washingTask.findMany({
        where,
        include: {
          order: {
            select: {
              id: true,
              bookingCode: true,
              status: true,
              customer: { include: { user: { select: { firstName: true, lastName: true } } } },
            },
          },
          orderItem: true,
          operator: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.washingTask.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async centerTasks(
    user: AuthenticatedUser,
    options: {
      status?: WashingStatus;
      page?: number;
      limit?: number;
      from?: string;
      to?: string;
      activeOnly?: boolean;
      unassigned?: boolean;
    } = {},
  ) {
    const branchWhere = user.branchIds?.length
      ? { branchId: { in: user.branchIds } }
      : user.role === UserRole.ADMIN
        ? {}
        : null;
    if (!branchWhere) return { items: [], meta: { page: options.page ?? 1, limit: options.limit ?? 10, total: 0, pages: 1 } };
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const where = {
      ...branchWhere,
      ...taskStatusWhere(options.status, options.activeOnly),
      ...(options.unassigned ? { operatorId: null } : {}),
      ...createdAtFilter(options.from, options.to),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.washingTask.findMany({
        where,
        include: {
          order: {
            select: {
              id: true,
              bookingCode: true,
              status: true,
              customer: { include: { user: { select: { firstName: true, lastName: true } } } },
            },
          },
          orderItem: true,
          operator: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.washingTask.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async assignTask(taskId: string, operatorId: string, actor: AuthenticatedUser) {
    const task = await this.prisma.washingTask.findUnique({
      where: { id: taskId },
      include: { order: { select: { status: true, bookingCode: true } } },
    });
    if (!task) throw new NotFoundException('Washing task not found');
    if (task.order.status !== OrderStatus.RECEIVED_AT_CENTER) {
      throw new BadRequestException(
        'Assign an operator only after the order is received at the center',
      );
    }
    await this.employeeUser(operatorId);

    const updated = await this.prisma.washingTask.update({
      where: { id: taskId },
      data: { operatorId, status: WashingStatus.ASSIGNED },
    });
    await this.auditService.record({
      actorUserId: actor.id,
      action: 'WASHING_TASK_ASSIGNED',
      entityType: 'WashingTask',
      entityId: taskId,
      description: 'Cleaning task assigned',
      metadata: { operatorId, orderId: task.orderId },
    });
    await this.notifyEmployee(operatorId, {
      type: 'washing.assigned',
      title: 'New cleaning task',
      message: `A cleaning task was assigned for order ${task.orderId}.`,
      data: { taskId, orderId: task.orderId },
    });
    return updated;
  }

  async updateTaskStatus(
    taskId: string,
    status: WashingStatus,
    actor: AuthenticatedUser,
    notes?: string,
  ) {
    const task = await this.prisma.washingTask.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Washing task not found');
    if (!staff(actor) && task.operatorId !== actor.employeeId) {
      throw new ForbiddenException('This cleaning task is not assigned to you');
    }
    if (task.status === WashingStatus.COMPLETED) {
      throw new BadRequestException('Task is already completed');
    }
    if (status === WashingStatus.IN_PROGRESS && !task.operatorId) {
      throw new BadRequestException('Assign an operator before starting cleaning');
    }

    const updated = await this.prisma.washingTask.update({
      where: { id: taskId },
      data: {
        status,
        notes: notes ?? task.notes,
        startedAt:
          status === WashingStatus.IN_PROGRESS
            ? (task.startedAt ?? new Date())
            : task.startedAt,
        completedAt:
          status === WashingStatus.COMPLETED ? new Date() : task.completedAt,
      },
    });

    if (status === WashingStatus.IN_PROGRESS) {
      const order = await this.prisma.order.findUnique({
        where: { id: task.orderId },
        select: { status: true, bookingCode: true },
      });
      if (order?.status === OrderStatus.RECEIVED_AT_CENTER) {
        await this.ordersService.transition(
          task.orderId,
          OrderStatus.WASHING_IN_PROGRESS,
          actor,
          'Cleaning started',
        );
      }
      await this.notifyRoles([UserRole.MANAGER, UserRole.ADMIN], {
        type: 'washing.status',
        title: 'Cleaning started',
        message: `Cleaning started for a task on order ${order?.bookingCode ?? task.orderId}.`,
        data: { taskId, orderId: task.orderId, status },
      });
    }
    if (status === WashingStatus.COMPLETED) {
      await this.notifyRoles([UserRole.MANAGER, UserRole.ADMIN], {
        type: 'washing.status',
        title: 'Cleaning task completed',
        message: `A cleaning task for order ${task.orderId} is complete.`,
        data: { taskId, orderId: task.orderId, status },
      });
    }

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'WASHING_TASK_STATUS',
      entityType: 'WashingTask',
      entityId: taskId,
      description: `${task.status} -> ${status}`,
      metadata: { orderId: task.orderId },
    });
    return updated;
  }

  async markReady(orderId: string, actor: AuthenticatedUser) {
    const tasks = await this.prisma.washingTask.findMany({
      where: { orderId },
      select: { status: true, operatorId: true },
    });
    if (!tasks.length || tasks.some((t) => t.status !== WashingStatus.COMPLETED)) {
      throw new BadRequestException('All cleaning tasks must be completed first');
    }
    if (
      actor.role === UserRole.OPERATOR &&
      (!actor.employeeId ||
        !tasks.some((task) => task.operatorId === actor.employeeId))
    ) {
      throw new ForbiddenException('This order is not assigned to you');
    }
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.WASHING_COMPLETED) {
      await this.ordersService.transition(
        orderId,
        OrderStatus.WASHING_COMPLETED,
        actor,
        'Cleaning completed',
      );
    }
    await this.ordersService.transition(
      orderId,
      OrderStatus.READY_FOR_DELIVERY,
      actor,
      'Shoes ready for return delivery',
    );

    await this.createReturn(orderId, undefined, actor);
    await this.notifyRoles([UserRole.MANAGER, UserRole.ADMIN, UserRole.DELIVERY], {
      type: 'washing.ready',
      title: 'Cleaning complete',
      message: `Order ${order.bookingCode} is cleaned and ready for return delivery.`,
      data: { orderId },
    });
    await this.notifyCustomer(orderId, {
      type: 'order.ready',
      title: 'Ready to return',
      message: `Order ${order.bookingCode} is cleaned. Pay the remaining balance to receive it.`,
      data: { orderId, requiresFinalPayment: true },
    });
    return this.prisma.order.findUnique({ where: { id: orderId } });
  }

  async inspections(orderItemId: string) {
    const items = await this.prisma.shoeInspection.findMany({
      where: { orderItemId },
      include: {
        inspector: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      take: 20,
    });
    return { items, meta: { page: 1, limit: 20, total: items.length, pages: 1 } };
  }

  async upsertInspection(
    orderItemId: string,
    actor: AuthenticatedUser,
    input: {
      conditionBefore?: string | null;
      conditionAfter?: string | null;
      notes?: string | null;
      beforePhotos?: string[];
      afterPhotos?: string[];
    },
  ) {
    if (!actor.employeeId) throw new ForbiddenException('Employee profile required');
    const item = await this.prisma.orderItem.findUnique({
      where: { id: orderItemId },
      include: { order: { select: { id: true, status: true } } },
    });
    if (!item) throw new NotFoundException('Order item not found');
    if (
      ![OrderStatus.RECEIVED_AT_CENTER, OrderStatus.WASHING_IN_PROGRESS, OrderStatus.WASHING_COMPLETED, OrderStatus.READY_FOR_DELIVERY].some(
        (value) => value === item.order.status,
      )
    ) {
      throw new BadRequestException('Order has not reached the cleaning center');
    }

    const inspection = await this.prisma.shoeInspection.upsert({
      where: { orderItemId },
      create: {
        orderItemId,
        inspectorId: actor.employeeId,
        conditionBefore: input.conditionBefore,
        conditionAfter: input.conditionAfter,
        notes: input.notes,
        beforePhotos: input.beforePhotos ?? [],
        afterPhotos: input.afterPhotos ?? [],
      },
      update: {
        inspectorId: actor.employeeId,
        conditionBefore: input.conditionBefore,
        conditionAfter: input.conditionAfter,
        notes: input.notes,
        beforePhotos: input.beforePhotos,
        afterPhotos: input.afterPhotos,
      },
    });

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'SHOE_INSPECTION_SAVED',
      entityType: 'ShoeInspection',
      entityId: inspection.id,
      description: 'Shoe inspection recorded',
      metadata: { orderItemId, orderId: item.order.id },
    });
    return inspection;
  }
}



