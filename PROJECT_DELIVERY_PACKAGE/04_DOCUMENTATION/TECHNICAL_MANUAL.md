# Technical Manual

## 1. Architecture

### Components
- **Mobile:** Flutter (`apps/mobile`)
- **Dashboard:** Next.js (`apps/dashboard`)
- **API:** NestJS (`apps/api`)
- **Database:** PostgreSQL via Prisma
- **Push:** Web Push (VAPID) for dashboard, FCM HTTP v1 for mobile
- **Realtime:** SSE (`/events`) for dashboard updates

### High-Level Flow
Mobile/Dashboard -> REST API (`/api/v1`) -> Prisma -> PostgreSQL  
API -> Push providers (Web Push/FCM) for notifications  
Dashboard -> SSE for live refresh

## 2. Repository Structure

```text
apps/
  api/        NestJS API + Prisma schema/migrations
  dashboard/  Next.js dashboard
  mobile/     Flutter app
docs/         Requirements/design
```

## 3. Backend (API)

### Key Modules
- `auth`: login/register/refresh/logout/reset/change/delete-account
- `customers`: customer profile/addresses
- `administration`: branches/employees/assignments
- `catalog`: services
- `orders`: order lifecycle, history, details
- `operations`: washing/delivery tasks
- `payments`: payment records, verification, receipts
- `notifications`: in-app notifications
- `push`: web/mobile push registration and dispatch
- `promotions`: home carousel media (admin CRUD + active public list)
- `uploads`: signed upload/read URLs
- `reports`: operational/financial summaries
- `realtime`: SSE events

### Security Controls
- JWT access/refresh tokens
- Role-based guards (`ADMIN`, `MANAGER`, `OPERATOR`, `DELIVERY`, `CUSTOMER`)
- Request validation (Zod/DTO validation)
- Rate limiting/throttling on sensitive endpoints
- Security headers, CORS config
- Prisma ORM (parameterized queries)

## 4. Database

- Schema: `apps/api/prisma/schema.prisma`
- Migrations: `apps/api/prisma/migrations/*`
- Apply: `npx prisma migrate deploy`

Main entities include User, Customer, Employee, Branch, Order, OrderItem, WashingTask, DeliveryTask, Payment, Notification, PushSubscription, Promotion, FileAsset.

## 5. Dashboard

- Next.js App Router (`apps/dashboard/app`)
- Role-aware navigation and route guard in `components/AppShell.tsx`
- API client with auth/session handling in `lib/api.ts`
- i18n dictionaries in `lib/i18n/*` (English/Amharic)
- Promotions admin page: `app/(app)/promotions/page.tsx`

## 6. Mobile

- Flutter app (`apps/mobile/lib`)
- API client/session: `api.dart`
- Localization: `localization.dart`
- Role-based screens and home/promotions carousel
- FCM push integration (`push.dart`, Firebase config)

## 7. Build & Test Commands

### API
```powershell
cd apps/api
npm ci
npm run lint
npm test
npm run build
```

### Dashboard
```powershell
cd apps/dashboard
npm ci
npm run lint
npm run typecheck
npm run build
```

### Mobile
```powershell
cd apps/mobile
flutter pub get
flutter analyze lib
flutter test
flutter build appbundle --release
```

## 8. Configuration

See `PROJECT_DELIVERY_PACKAGE/03_DEPLOYMENT/README.md` for env vars and deployment steps.

## 9. Maintenance

- Take DB backup before migrations.
- Monitor API errors/logs and push delivery.
- Rotate secrets/keys when staff changes.
- Test role access after permission changes.
- Rebuild mobile AAB for every release.
