import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { CurrentUser } from '../../common/decorators.js';
import type { RealtimeEvent } from './realtime.service.js';
import { RealtimeService } from './realtime.service.js';

@ApiTags('Realtime')
@Controller()
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  @Sse('events')
  @ApiOperation({ summary: 'Stream live notification and order events for the current user' })
  events(@CurrentUser() user: AuthenticatedUser): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      if (!this.realtime.canSubscribe(user.id)) {
        subscriber.next({ type: 'ready', data: { limited: true, at: Date.now() } });
        subscriber.complete();
        return;
      }

      let since = new Date(Date.now() - 1000);
      const seen = new Set<string>();

      const emit = (event: RealtimeEvent) => {
        if (seen.has(event.id)) return;
        seen.add(event.id);
        if (seen.size > 500) {
          const oldest = seen.values().next().value;
          if (oldest) seen.delete(oldest);
        }
        subscriber.next({ id: event.id, type: event.type, data: event.data });
      };

      const unsubscribe = this.realtime.subscribe(user.id, emit);

      // Serverless instances cannot share the in-memory event bus reliably, and
      // per-connection DB polling would multiply queries with every open tab.
      // Clients already poll/fetch on their own, so replay is local-only there.
      const poll = process.env.VERCEL
        ? null
        : setInterval(() => {
            const checkpoint = new Date();
            void this.realtime
              .recentNotifications(user.id, since)
              .then((events) => {
                since = checkpoint;
                for (const event of events) emit(event);
              })
              .catch(() => {});
          }, 10_000);

      const heartbeat = setInterval(() => {
        subscriber.next({ type: 'ping', data: { at: Date.now() } });
      }, 15_000);

      const maxLifetime = setTimeout(() => subscriber.complete(), 5 * 60_000);

      subscriber.next({ type: 'ready', data: { at: Date.now() } });

      return () => {
        if (poll) clearInterval(poll);
        clearInterval(heartbeat);
        clearTimeout(maxLifetime);
        unsubscribe();
        seen.clear();
      };
    });
  }
}
