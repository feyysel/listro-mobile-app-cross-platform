# 03. Deployment (Installation & Configuration)

## System Components

| Component | Tech | Typical hosting |
|---|---|---|
| API | NestJS + Prisma | Vercel / Node server |
| Dashboard | Next.js | Vercel |
| Mobile app | Flutter | Google Play (AAB) |
| Database | PostgreSQL | Neon / managed Postgres |
| Push | Web Push (VAPID) + FCM | Vercel env + Firebase |

## 1. Prerequisites

- Node.js 20+ and npm
- PostgreSQL database
- Flutter SDK (for mobile builds)
- Firebase project (for mobile FCM push)
- Vercel project(s) for API and dashboard (or equivalent hosting)

## 2. Environment Configuration (API)

Create `apps/api/.env` (do not commit):

```env
NODE_ENV=production
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require
JWT_ACCESS_SECRET=replace-with-strong-secret
JWT_REFRESH_SECRET=replace-with-strong-secret
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=7d
CORS_ORIGINS=https://listro-dashboard.vercel.app
LOG_LEVEL=info
APP_NAME=Listro
ENABLE_SWAGGER=false

# Web Push (dashboard)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:support@example.com

# Mobile FCM push
FIREBASE_SERVICE_ACCOUNT={"type":"service_account",...}
# or FIREBASE_SERVICE_ACCOUNT_BASE64=...

# Optional tuning
DATABASE_POOL_MAX=1
```

## 3. Environment Configuration (Dashboard)

`apps/dashboard/.env` (or Vercel env vars):

```env
NEXT_PUBLIC_API_BASE_URL=https://listro-mobile-app-cross-platform.vercel.app/api/v1
```

## 4. Install & Run Locally

### API
```powershell
cd apps/api
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

### Dashboard
```powershell
cd apps/dashboard
npm ci
npm run dev
```

### Mobile
```powershell
cd apps/mobile
flutter pub get
flutter run
```

## 5. Production Build / Deploy

### API (Vercel)
- Root: `apps/api` (or configured project root)
- Build: `npm run build`
- Ensure env vars are set (see section 2)
- Run migrations against production DB before/after deploy:

```powershell
cd apps/api
npx prisma migrate deploy
```

### Dashboard (Vercel)
- Root: `apps/dashboard`
- Build: `npm run build`
- Set `NEXT_PUBLIC_API_BASE_URL` to production API URL

### Mobile (Android AAB)
```powershell
cd apps/mobile
flutter clean
flutter pub get
flutter build appbundle --release
```
Output: `apps/mobile/build/app/outputs/bundle/release/app-release.aab`

Signing:
- `apps/mobile/android/key.properties` (local, not committed)
- upload keystore file (local, secure)

## 6. Post-Deployment Checks

- [ ] API health: `GET /api/v1/health`
- [ ] Dashboard loads and login works
- [ ] Role-based access works (admin/manager/operator/delivery)
- [ ] Order/payment flows work
- [ ] Push notifications work (web + mobile)
- [ ] Privacy/Account deletion URLs are live
- [ ] Promotions load on mobile home

## 7. Security / Operations

- Use strong JWT secrets and rotate when needed.
- Keep `ENABLE_SWAGGER=false` in production unless explicitly needed.
- Do not expose service accounts/keystore/private keys.
- Enable DB backups and monitoring.
- Use HTTPS for all public endpoints.
