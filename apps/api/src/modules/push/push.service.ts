import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createSign } from 'node:crypto';
import { generateVAPIDKeys, sendNotification, setVapidDetails } from 'web-push';
import { PushPlatform } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface PushPayload {
  title: string;
  body: string;
  type?: string;
  data?: Record<string, unknown>;
}

export interface PushSubscriptionInput {
  platform: PushPlatform;
  token: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

interface FirebaseConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const VAPID_PUBLIC_KEY = 'push.vapid.public';
const VAPID_PRIVATE_KEY = 'push.vapid.private';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

function base64Url(value: string | Buffer) {
  return Buffer.from(value).toString('base64url');
}

function orderUrl(data: Record<string, unknown> | undefined) {
  const orderId = data?.orderId;
  return typeof orderId === 'string' && orderId.length > 0
    ? `/orders?order=${encodeURIComponent(orderId)}`
    : '/dashboard';
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private vapidReady: Promise<string> | null = null;
  private fcmConfig: FirebaseConfig | null | undefined;
  private fcmAccessToken: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async publicKey(): Promise<string | null> {
    try {
      return await this.ensureVapid();
    } catch (error) {
      this.logger.warn(`Push notifications are not configured: ${errorMessage(error)}`);
      return null;
    }
  }

  async subscribe(
    userId: string,
    input: PushSubscriptionInput,
    userAgent?: string,
  ) {
    if (input.platform === PushPlatform.WEB && (!input.keys?.p256dh || !input.keys?.auth)) {
      throw new BadRequestException('Web push subscription keys are required');
    }

    await this.prisma.pushSubscription.deleteMany({
      where: { token: input.token, userId: { not: userId } },
    });

    return this.prisma.pushSubscription.upsert({
      where: { token: input.token },
      update: {
        userId,
        platform: input.platform,
        p256dh: input.keys?.p256dh ?? null,
        auth: input.keys?.auth ?? null,
        userAgent: userAgent ?? null,
      },
      create: {
        userId,
        platform: input.platform,
        token: input.token,
        p256dh: input.keys?.p256dh ?? null,
        auth: input.keys?.auth ?? null,
        userAgent: userAgent ?? null,
      },
      select: { id: true, platform: true },
    });
  }

  async unsubscribe(userId: string, token: string) {
    const result = await this.prisma.pushSubscription.deleteMany({
      where: { userId, token },
    });
    return { removed: result.count };
  }

  async sendToUsers(userIds: string[], payload: PushPayload) {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (ids.length === 0) return;

    const subscriptions = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: ids } },
    });
    if (subscriptions.length === 0) return;

    await Promise.allSettled(
      subscriptions.map((subscription) => this.sendToSubscription(subscription, payload)),
    );
  }

  private async sendToSubscription(
    subscription: {
      id: string;
      platform: PushPlatform;
      token: string;
      p256dh: string | null;
      auth: string | null;
    },
    payload: PushPayload,
  ) {
    if (subscription.platform === PushPlatform.WEB) {
      await this.sendWebPush(subscription, payload);
      return;
    }
    await this.sendFirebasePush(subscription, payload);
  }

  private async sendWebPush(
    subscription: {
      id: string;
      token: string;
      p256dh: string | null;
      auth: string | null;
    },
    payload: PushPayload,
  ) {
    if (!subscription.p256dh || !subscription.auth) return;

    try {
      await this.ensureVapid();
      await sendNotification(
        {
          endpoint: subscription.token,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify({
          title: payload.title,
          body: payload.body,
          type: payload.type,
          data: payload.data ?? {},
          url: orderUrl(payload.data),
        }),
        { TTL: 60 * 60, urgency: 'high', timeout: 6000 },
      );
    } catch (error) {
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await this.prisma.pushSubscription
          .deleteMany({ where: { id: subscription.id } })
          .catch(() => undefined);
        return;
      }
      this.logger.warn(`Web push failed: ${errorMessage(error)}`);
    }
  }

  private async sendFirebasePush(
    subscription: { id: string; token: string },
    payload: PushPayload,
  ) {
    const config = this.firebaseConfig();
    if (!config) return;

    try {
      const accessToken = await this.firebaseAccessTokenFor(config);
      const data: Record<string, string> = {};
      if (payload.type) data.type = payload.type;
      if (typeof payload.data?.orderId === 'string') {
        data.orderId = payload.data.orderId;
      }

      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token: subscription.token,
              notification: { title: payload.title, body: payload.body },
              data,
              android: {
                priority: 'HIGH',
                notification: { channel_id: 'listro_updates', sound: 'default' },
              },
              apns: {
                payload: {
                  aps: { sound: 'default', badge: 1, 'content-available': 1 },
                },
              },
            },
          }),
          signal: AbortSignal.timeout(8000),
        },
      );

      if (response.ok) return;

      const body = await response.text();
      if (body.includes('UNREGISTERED') || body.includes('INVALID_ARGUMENT')) {
        await this.prisma.pushSubscription
          .deleteMany({ where: { id: subscription.id } })
          .catch(() => undefined);
        return;
      }
      this.logger.warn(`Firebase push failed (${response.status}): ${body.slice(0, 300)}`);
    } catch (error) {
      this.logger.warn(`Firebase push failed: ${errorMessage(error)}`);
    }
  }

  private firebaseConfig(): FirebaseConfig | null {
    if (this.fcmConfig !== undefined) return this.fcmConfig;

    const raw = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT')?.trim();
    if (!raw) {
      this.fcmConfig = null;
      return null;
    }

    try {
      const json = raw.startsWith('{')
        ? raw
        : Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(json) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        this.fcmConfig = null;
        return null;
      }
      this.fcmConfig = {
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key,
      };
      return this.fcmConfig;
    } catch (error) {
      this.logger.warn(`Firebase service account is invalid: ${errorMessage(error)}`);
      this.fcmConfig = null;
      return null;
    }
  }

  private async firebaseAccessTokenFor(config: FirebaseConfig) {
    if (this.fcmAccessToken && Date.now() < this.fcmAccessToken.expiresAt - 60_000) {
      return this.fcmAccessToken.value;
    }

    const now = Math.floor(Date.now() / 1000);
    const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = base64Url(
      JSON.stringify({
        iss: config.clientEmail,
        scope: FCM_SCOPE,
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      }),
    );
    const signer = createSign('RSA-SHA256');
    signer.update(`${header}.${claims}`);
    signer.end();
    const signature = signer.sign(config.privateKey).toString('base64url');
    const assertion = `${header}.${claims}.${signature}`;

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      throw new Error(`Google token request failed (${response.status})`);
    }

    const result = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!result.access_token) throw new Error('Google token response had no access token');

    this.fcmAccessToken = {
      value: result.access_token,
      expiresAt: Date.now() + (result.expires_in ?? 3600) * 1000,
    };
    return result.access_token;
  }

  private ensureVapid(): Promise<string> {
    if (!this.vapidReady) {
      this.vapidReady = this.configureVapid().catch((error) => {
        this.vapidReady = null;
        throw error;
      });
    }
    return this.vapidReady;
  }

  private async configureVapid(): Promise<string> {
    let publicKey = this.config.get<string>('VAPID_PUBLIC_KEY')?.trim() ?? '';
    let privateKey = this.config.get<string>('VAPID_PRIVATE_KEY')?.trim() ?? '';

    if (!publicKey || !privateKey) {
      const stored = await this.readVapidSettings();
      publicKey = publicKey || stored.publicKey;
      privateKey = privateKey || stored.privateKey;
    }

    if (!publicKey || !privateKey) {
      const generated = generateVAPIDKeys();
      await this.saveSetting(VAPID_PUBLIC_KEY, generated.publicKey);
      await this.saveSetting(VAPID_PRIVATE_KEY, generated.privateKey);
      const stored = await this.readVapidSettings();
      publicKey = stored.publicKey || generated.publicKey;
      privateKey = stored.privateKey || generated.privateKey;
    }

    const configuredSubject = this.config.get<string>('VAPID_SUBJECT')?.trim();
    const email = this.config.get<string>('SUPPORT_CONTACT_EMAIL') ?? 'support@listro.com';
    const subject = configuredSubject
      ? configuredSubject.includes(':')
        ? configuredSubject
        : `mailto:${configuredSubject}`
      : `mailto:${email}`;

    setVapidDetails(subject, publicKey, privateKey);
    return publicKey;
  }

  private async readVapidSettings() {
    const settings = await this.prisma.systemSetting.findMany({
      where: { key: { in: [VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY] } },
    });
    return {
      publicKey: settings.find((setting) => setting.key === VAPID_PUBLIC_KEY)?.value ?? '',
      privateKey: settings.find((setting) => setting.key === VAPID_PRIVATE_KEY)?.value ?? '',
    };
  }

  private async saveSetting(key: string, value: string) {
    try {
      await this.prisma.systemSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      });
    } catch {
      // Another instance may have created the key first; the caller re-reads it.
    }
  }
}
