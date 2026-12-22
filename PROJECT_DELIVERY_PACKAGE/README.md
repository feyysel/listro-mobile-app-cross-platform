# Listro Project Delivery Package

**Project:** Listro Shoe Cleaning Service Platform  
**Prepared:** 2026-12-22  
**Package version:** 1.0

This package contains the delivery materials for the Listro system (mobile app, admin/staff dashboard, and backend API).

## Contents

| No. | Folder | Description |
|---|---|---|
| 01 | [01_SOURCE_CODE](./01_SOURCE_CODE/README.md) | Complete source code location, repository, structure, and archive instructions |
| 02 | [02_DATABASE](./02_DATABASE/README.md) | Database schema, migrations, backup/restore instructions, and backup artifacts |
| 03 | [03_DEPLOYMENT](./03_DEPLOYMENT/README.md) | Installation, environment, deployment, and configuration guide |
| 04 | [04_DOCUMENTATION](./04_DOCUMENTATION/README.md) | User manual, admin manual, and technical manual |
| 05 | [05_TESTING_REPORTS](./05_TESTING_REPORTS/README.md) | Test plan, test cases/results, and UAT report template |
| 06 | [06_TRAINING](./06_TRAINING/README.md) | Training materials, agenda, and video recording checklist |
| 07 | [07_LEGAL_DOCUMENTS](./07_LEGAL_DOCUMENTS/README.md) | License, warranty, and agreement templates (for legal review/signature) |
| 08 | [08_ACCEPTANCE](./08_ACCEPTANCE/README.md) | Handover checklist and acceptance certificate |

## Delivered System Components

- **Mobile app (Flutter):** `apps/mobile` ? customer/staff mobile workflows (Android-ready; iOS push requires Apple Developer/APNs setup).
- **Dashboard (Next.js):** `apps/dashboard` ? admin/manager/operator/delivery web workspace.
- **Backend API (NestJS + Prisma):** `apps/api` ? REST API, auth/RBAC, business logic, PostgreSQL data model.

## Live References

- API: https://listro-mobile-app-cross-platform.vercel.app/api/v1
- Dashboard: https://listro-dashboard.vercel.app
- Privacy Policy: https://listro-dashboard.vercel.app/privacy-policy
- Account Deletion: https://listro-dashboard.vercel.app/account-deletion

## Notes

- Legal documents in section 07 are delivery templates and should be reviewed/finalized by the appropriate legal/business owner before signature.
- Testing/UAT section includes executed technical checks and UAT templates; production smoke/UAT sign-off should be completed with the client using section 08.
- Secrets (DB passwords, JWT secrets, Firebase service account, VAPID private key, keystore passwords) must be handed over through a secure channel, not committed to Git.
