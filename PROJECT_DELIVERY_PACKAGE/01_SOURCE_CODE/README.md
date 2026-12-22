# 01. Source Code

## Source Location

Primary working repository (this delivery):  
`C:\Users\hp\Desktop\listro`

Git remote:
- https://github.com/feyysel/listro-mobile-app-cross-platform.git

## Complete Source Structure

```text
listro/
  apps/
    api/        # NestJS backend API (Prisma, PostgreSQL)
    dashboard/  # Next.js dashboard (admin/staff)
    mobile/     # Flutter mobile app (customer/staff)
  docs/         # Project requirements/design notes
```

## Key Modules

### API (`apps/api`)
- Auth/RBAC/JWT sessions, password reset, account deletion
- Customers, addresses, branches, services, orders
- Washing/operations, deliveries, payments, ratings
- Notifications (in-app + Web Push + FCM), realtime events
- Promotions (home carousel media)
- Uploads, reports, audit/settings

### Dashboard (`apps/dashboard`)
- Role-based workspace (Admin/Manager/Operator/Delivery)
- Orders, history, washing, deliveries, payments, reports
- Customers, branches, services, team, promotions, settings
- Amharic/English language support
- PWA/push notification support

### Mobile (`apps/mobile`)
- Customer booking/order/payment/history/profile flows
- Staff role flows (manager/operator/delivery)
- Push notifications (FCM), local language support
- Promotions carousel, order tracking, account deletion

## How to Create a Source Archive (for handover)

Run from repository root:

```powershell
git archive --format=zip --output Listro-source-code.zip HEAD
```

Optional (include full git history): provide repository access or a bare mirror.

## Included Archive

- `Listro-source-code.zip` (generated from current Git HEAD)

## Source Code Handover Checklist

- [ ] Repository access granted
- [ ] Branch/tag identified for release
- [ ] `.env` / secrets transferred securely (not in Git)
- [ ] Android signing keystore transferred securely (not in Git)
- [ ] Firebase/VAPID credentials transferred securely
