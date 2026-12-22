# 02. Database

## Database Overview

- **Type:** PostgreSQL
- **ORM:** Prisma (v7)
- **Schema source:** `apps/api/prisma/schema.prisma`
- **Migrations:** `apps/api/prisma/migrations/`
- **Generated schema SQL:** `./schema.sql` (generated from Prisma schema)

## Included Files

- `schema.sql` — full database schema SQL generated from Prisma schema.
- `backup_instructions.md` — how to create/restore backups.
- `migration_list.txt` — migration history.

## Restore / Setup (new environment)

1. Create an empty PostgreSQL database.
2. Configure `DATABASE_URL` in `apps/api/.env`.
3. Apply migrations:

```powershell
cd apps/api
npx prisma migrate deploy
```

4. (Optional) generate Prisma client:

```powershell
npx prisma generate
```

## Production Backup Policy (recommended)

- Enable automated daily backups in the managed PostgreSQL provider (Neon/Supabase/RDS/etc.).
- Keep point-in-time recovery enabled where available.
- Before every production deployment/migration, take a manual backup.
- Store backups in secure access-controlled storage.
- Test restore quarterly.

## Important Data Tables (high level)

- Users/auth: `User`, `RefreshToken`, `PasswordResetToken`, `PushSubscription`
- Customers/operations: `Customer`, `Address`, `Shoe`, `Branch`, `Employee`, `BranchEmployee`
- Orders/workflow: `Order`, `OrderItem`, `OrderStatusHistory`, `WashingTask`, `Inspection`, `DeliveryTask`
- Payments/feedback: `Payment`, `Rating`, `Notification`
- Admin/content: `Promotion`, `FileAsset`, `SystemSetting`, `AuditLog`, `IdempotencyRecord`
