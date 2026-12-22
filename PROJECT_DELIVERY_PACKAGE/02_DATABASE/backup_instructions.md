# Database Backup & Restore Instructions

## 1. Create Backup (PostgreSQL)

### Full backup (schema + data) - recommended

```powershell
pg_dump "$env:DATABASE_URL" --format=custom --file="listro_backup_YYYYMMDD_HHMM.dump"
```

### Plain SQL backup

```powershell
pg_dump "$env:DATABASE_URL" --no-owner --no-privileges --file="listro_backup_YYYYMMDD_HHMM.sql"
```

### Schema only

```powershell
pg_dump "$env:DATABASE_URL" --schema-only --no-owner --no-privileges --file="listro_schema_YYYYMMDD_HHMM.sql"
```

## 2. Restore Backup

### Restore custom dump

```powershell
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$env:DATABASE_URL" listro_backup_YYYYMMDD_HHMM.dump
```

### Restore SQL file

```powershell
psql "$env:DATABASE_URL" -f listro_backup_YYYYMMDD_HHMM.sql
```

## 3. Prisma Migration Commands

```powershell
cd apps/api
npx prisma migrate deploy    # apply migrations (production)
npx prisma migrate status    # check status
npx prisma generate          # regenerate client
```

## 4. Handover Backup Checklist

- [ ] Latest full DB backup taken and stored securely
- [ ] Backup file name includes date/time
- [ ] Restore tested on staging/clean DB
- [ ] Migration status confirmed (`prisma migrate status`)
- [ ] Admin/seed credentials documented securely

## 5. Notes

- Do not commit DB backups containing real personal data to Git.
- Transfer backup files through secure storage (encrypted drive / secure cloud bucket).
- If using Neon/managed Postgres, also export provider backup/snapshot details.
