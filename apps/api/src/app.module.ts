import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { CacheModule } from '@nestjs/cache-manager';
import { ScopedHttpCacheInterceptor } from './common/cache/scoped-http-cache.interceptor.js';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { SimpleThrottlerGuard } from './common/throttler/simple-throttler.guard.js';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { envSchema } from './config/env.validation.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { AdministrationModule } from './modules/administration/administration.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { OperationsModule } from './modules/operations/operations.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { RatingsModule } from './modules/ratings/ratings.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { UploadsModule } from './modules/uploads/uploads.module.js';
import { PromotionsModule } from './modules/promotions/promotions.module.js';
import { ExpensesModule } from './modules/expenses/expenses.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { RealtimeModule } from './modules/realtime/realtime.module.js';
import { PushModule } from './modules/push/push.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';

const observeEnabled =
  !!process.env.OBSERVE_APP_KEY &&
  !!process.env.OBSERVE_APP_SECRET &&
  process.env.OBSERVE_APP_KEY !== 'YOUR_APP_KEY' &&
  process.env.OBSERVE_APP_SECRET !== 'YOUR_APP_SECRET';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
    }),
    // Scoped by user+branch in ScopedHttpCacheInterceptor; short TTL prevents staleness.
    CacheModule.register({
      isGlobal: true,
      ttl: 30_000,
    }),
    ...(observeEnabled
      ? [
          ObserveModule.forRoot({
            appKey: process.env.OBSERVE_APP_KEY!,
            appSecret: process.env.OBSERVE_APP_SECRET!,
            serviceId: 'api',
          }),
        ]
      : []),

    JwtModule.register({}),
    PrismaModule,
    AuditModule,
    AuthModule,
    CustomersModule,
    CatalogModule,
    AdministrationModule,
    OrdersModule,
    OperationsModule,
    PaymentsModule,
    RatingsModule,
    NotificationsModule,
    ReportsModule,
    UploadsModule,
    PromotionsModule,
    ExpensesModule,
    HealthModule,
    RealtimeModule,
    PushModule,
    SettingsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ScopedHttpCacheInterceptor },
    { provide: APP_GUARD, useClass: SimpleThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
