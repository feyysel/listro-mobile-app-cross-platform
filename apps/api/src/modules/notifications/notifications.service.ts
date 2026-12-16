import { waitUntil } from '@vercel/functions';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

export interface NotificationPayload {
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  entityType?: string;
  entityId?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly push: PushService,
  ) {}

  async notify(payload: NotificationPayload) {
    const notification = await this.persist(payload);
    this.schedulePush([payload.userId], payload);
    return notification;
  }

  async notifyMany(userIds: string[], payload: Omit<NotificationPayload, 'userId'>) {
    const recipients = [...new Set(userIds.filter(Boolean))];
    const notifications = await Promise.all(
      recipients.map((userId) => this.persist({ ...payload, userId })),
    );
    this.schedulePush(recipients, payload);
    return notifications;
  }

  private schedulePush(
    userIds: string[],
    payload: Omit<NotificationPayload, 'userId'>,
  ): void {
    const task = this.dispatchPush(userIds, payload);
    try {
      // On Vercel this keeps push delivery alive after the HTTP response.
      // Locally waitUntil is a no-op, so the promise still runs in-process.
      waitUntil(task);
    } catch {
      void task;
    }
  }

  private async dispatchPush(
    userIds: string[],
    payload: Omit<NotificationPayload, 'userId'>,
  ) {
    try {
      await this.push.sendToUsers(userIds, {
        title: payload.title,
        body: payload.message,
        type: payload.type,
        data: payload.data,
      });
    } catch (error) {
      // Push delivery is best-effort; the notification is already persisted.
      this.logger.warn(
        `Push dispatch failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async persist(payload: NotificationPayload) {
    const notification = await this.prisma.notification.create({
      data: {
        userId: payload.userId,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        data: (payload.data ?? {}) as object,
      },
    });

    this.realtime.publishToUsers([payload.userId], {
      id: `notification:${notification.id}`,
      type: 'notification',
      data: {
        id: notification.id,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        data: notification.data ?? {},
        isRead: notification.isRead,
        createdAt: notification.createdAt.toISOString(),
      },
    });

    return notification;
  }

  async findMine(userId: string, page: number, limit: number, onlyUnread: boolean) {
    const where = { userId, ...(onlyUnread ? { isRead: false } : {}) };
    const [items, unreadCount, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      items,
      unreadCount,
      meta: { page, limit, total, pages: Math.ceil(total / limit) },
    };
  }

  async markRead(userId: string, id: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
    });
    if (!notification) return null;

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async clearAll(userId: string) {
    const result = await this.prisma.notification.deleteMany({ where: { userId } });

    this.realtime.publishToUsers([userId], {
      id: `notification:cleared:${Date.now()}`,
      type: 'notification',
      data: { cleared: true },
    });

    return { removed: result.count };
  }
}
