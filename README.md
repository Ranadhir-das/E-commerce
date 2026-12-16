# SASA Ayurveda E-Commerce Platform

Full-stack Ayurvedic e-commerce storefront, customer account portal, checkout & order fulfilment engine, invoicing, verified reviews, CMS, and RBAC administration console built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Prisma 7, and PostgreSQL.

## Local Development Workflow

- **Node.js LTS:** Project-isolated Node.js `24.24.0` LTS (via `.nvmrc` / `scripts/run-with-node24.ps1`).
- **PostgreSQL:** Dedicated local development (`sasa_ayurveda_dev`) and test (`sasa_ayurveda_test`) databases with restricted non-superuser roles and `scram-sha-256` authentication.

```powershell
# 1. Copy environment template and set local non-production credentials
Copy-Item .env.example .env

# 2. Start / check / stop isolated local PostgreSQL (127.0.0.1:5433)
.\scripts\db-start.ps1
.\scripts\db-status.ps1
.\scripts\db-stop.ps1

# 3. Apply Prisma migrations to development and test databases
.\scripts\dev-migrate.ps1 -Target all

# 4. Seed local development catalogue and CMS fixtures (guarded against production)
.\scripts\run-with-node24.ps1 npm run seed:dev-catalogue
.\scripts\run-with-node24.ps1 npm run seed:dev-content

# 5. Provision a local development administrator securely (disabled in production)
.\scripts\run-with-node24.ps1 npm run provision:dev-admin

# 6. Run standalone idempotent unpaid stock reservation expiry worker
.\scripts\run-with-node24.ps1 npx tsx scripts/expire-reservations.ts

# 7. Start local development server (http://127.0.0.1:3000)
.\scripts\dev-start.ps1

# 8. Run quality and test suites
.\scripts\run-with-node24.ps1 npm run typecheck
.\scripts\run-with-node24.ps1 npm run lint
.\scripts\run-with-node24.ps1 npm run test:unit
.\scripts\run-with-node24.ps1 npm run test:integration
.\scripts\run-with-node24.ps1 npm run test:e2e
.\scripts\run-with-node24.ps1 npm run build
```

## Security & Operational Guardrails

- Never commit `.env`, `.local/`, `.runtime/`, `uploads/`, database dumps, or credentials.
- Automated integration tests strictly assert `TEST_DATABASE_URL` targets local `sasa_ayurveda_test` before destructive cleanup.
- Production HTTPS and `Secure` session cookie invariants remain enforced when `NODE_ENV=production`.
- Live Razorpay (`rzp_live_*`) keys are rejected in non-production environments; the local sandbox mock payment provider is strictly disabled in `NODE_ENV=production`.
