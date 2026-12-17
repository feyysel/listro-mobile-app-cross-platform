import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { Throttle } from '../../common/throttler/simple-throttler.guard.js';
import { PushPlatform } from '../../generated/prisma/client.js';
import { PushService } from './push.service.js';

const subscribeSchema = z.object({
  platform: z.nativeEnum(PushPlatform).default(PushPlatform.WEB),
  token: z.string().trim().min(10).max(4096),
  keys: z
    .object({
      p256dh: z.string().trim().min(1).max(512),
      auth: z.string().trim().min(1).max(512),
    })
    .optional(),
});

const unsubscribeSchema = z.object({
  token: z.string().trim().min(1).max(4096),
});

@ApiTags('Push')
@Controller('push')
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Get('public-key')
  @ApiOperation({ summary: 'Public VAPID key for browser push subscriptions' })
  async publicKey() {
    return { publicKey: await this.pushService.publicKey() };
  }

  @Get('status')
  @ApiOperation({ summary: 'Push subscriptions registered for the current user' })
  status(@CurrentUser() user: AuthenticatedUser) {
    return this.pushService.status(user.id);
  }

  @Post('subscribe')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a browser endpoint or mobile device token' })
  subscribe(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: subscribeSchema }) body: z.infer<typeof subscribeSchema>,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.pushService.subscribe(user.id, body, userAgent);
  }

  @Post('unsubscribe')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Remove a browser endpoint or mobile device token' })
  unsubscribe(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: unsubscribeSchema }) body: z.infer<typeof unsubscribeSchema>,
  ) {
    return this.pushService.unsubscribe(user.id, body.token);
  }

  @Post('test')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send a test push notification to the current user' })
  async test(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.pushService.sendToUsers([user.id], {
      title: 'Listro notifications are on',
      body: 'You will receive order updates here, even when the app is closed.',
      type: 'push.test',
      data: {},
    });
    return {
      sent: result.delivered > 0,
      subscriptions: result.subscriptions,
      delivered: result.delivered,
    };
  }
}
