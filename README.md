# CoachingVerse

A multi-tenant school / coaching management platform built with Next.js, Prisma and PostgreSQL. Every institution gets its own branded tenant workspace, while a separate **SuperAdmin SaaS layer** sells projects by **student and teacher seat counts**.

---

## Status

**Built and working now**

- **SuperAdmin platform**
  - Projects with subdomain URLs, statuses (trial/active/suspended/archived)
  - Packages (base price + included seats + per-seat overage pricing)
  - Subscriptions with explicit student/teacher quotas
  - Invoice generation from current quotas, discounts, manual payments (full/partial)
  - Quota-increase request inbox with approve/reject
  - Platform dashboard (MRR, outstanding, quota alerts) and audit log
  - Project provisioning transaction: project + settings + subscription + first admin + default permissions
- **Tenant application**
  - Subdomain login, JWT cookie sessions, server-side role/permission checks on pages and actions
  - Dashboard with seat-usage meters
  - Classes (type, auto-attendance, ID card file), sections (auto code, nick name, in-charge, shift), subjects (assessment components, groups, teachers in charge, bound papers)
  - Inline numerical ordering and activate / deactivate straight from the class, section and subject lists
  - Subject cloning between classes with a preview, conflict rules (skip / overwrite) and re-linking of paired subjects
  - Subject assignments per class, section and group; roster of the students taking a subject
  - Bulk student-subject assignment (students × subjects, major / fourth / additional) plus a per-student subject page
  - Students (full profile: parents, guardians, structured addresses, public exam), teachers, staff, committee — every legacy field
  - Automatic portal accounts for students and teachers; teachers enter marks only for their own subjects
  - Users and per-role permission matrix; disabled accounts lose access immediately
  - Settings/branding/uploads, access logs, deleted-data restore and quota-increase requests
  - Exams & model tests, editable exam subjects/components, keyboard mark-entry grid
  - Single grading engine: component conversion, individual/overall passing, 4th-subject bonus, bound papers, GPA, merit positions
  - Tabulation sheet, printable marksheets, printable routines, admit cards + printable seat tokens
  - Exam reports: fail list, subject-wise grade counts, top performers
  - Digital attendance, teacher/staff attendance, attendance % and collegiate classification reports  - Fee items, fee packages, student fee accounts, monthly bill generation, manual payments, waivers, ledger
  - Leaves (apply, approve/reject) and library (catalogue, issue/return, due tracking)
  - Student and teacher self-service portals with their own navigation
  - Public portals for published results, admit card, fee statement and admission applications
  - Password change for every signed-in account
  - Attendance reports for students, teachers and staff, plus biometric machine sync
  - Messaging: templates, merge tags, SMS/WhatsApp sending and a delivery log
  - ID cards: templates, card lifecycle (pending → printed → delivered) and CR80 printing
  - Testimonials and transfer-certificate printing with issue tracking
  - Admissions: campaigns, dynamic application forms, public apply, payment recording, enrolment
  - Exam reports: fail list, subject-wise grade counts, top performers
  - Class-test carry-over into main-exam components
  - Partner API, admissions payment callback, JSON backup, CSV import/export

**Roadmap (not yet built)**

- Native Excel (.xlsx) import/export and DOCX reports — CSV and JSON are supported today
- SuperAdmin impersonation, Postgres RLS, automated Playwright suite
- Custom domains per project

---

## Stack

- Next.js 15 (App Router, Server Components + Server Actions), React 19, TypeScript
- Tailwind CSS + hand-built shadcn-style primitives, Lucide icons
- PostgreSQL + Prisma ORM
- `jose` JWT cookies (separate platform/tenant realms), bcrypt password hashing
- `sharp` for photo normalisation (300×300 JPEG)
- Vitest for grading/invoice unit tests

---

## Quick start (local)

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Database** — use any PostgreSQL 14+ instance. The repo was developed against Prisma's embedded local Postgres:

   ```bash
   npx prisma dev -d -n coachingverse
   npx prisma dev ls        # copy the printed DATABASE_URL
   ```

   Put that URL in `.env` (see `.env.example`), then:

   ```bash
   npm run db:push
   npm run db:seed
   ```

   The bundled `.env` points at Prisma's embedded Postgres with
   `connection_limit=1&pgbouncer=true`. Those two parameters prevent the local
   PGlite proxy from colliding on prepared-statement names
   (`prepared statement "sX" already exists`). Remove them when using a real
   PostgreSQL server.

   For a normal PostgreSQL server use e.g.
   `postgresql://postgres:postgres@localhost:5432/coachingverse?sslmode=disable`.

3. **Run**

   ```bash
   npm run dev
   ```

4. **Open**

   | Area | URL |
   |---|---|
   | Marketing / SuperAdmin | <http://localhost:3000> · <http://localhost:3000/superadmin> |
   | Demo tenant | <http://demo.lvh.me:3000> |
   | Trial tenant | <http://sunrise.lvh.me:3000> |

   `lvh.me` resolves to `127.0.0.1`. Tenant subdomains are rewritten internally to `/t/[project]/…`.

   **Seeded credentials**

   | Role | Email | Password |
   |---|---|---|
   | Platform SuperAdmin | `superadmin@coachingverse.local` | `Admin@12345` |
   | Demo project admin | `admin@demo.local` | `Admin@12345` |
   | Sunrise project admin | `admin@sunrise.local` | `Admin@12345` |

   These are development passwords. A production build (`NODE_ENV=production`)
   does not create the demo and trial projects at all unless `SEED_DEMO=true` is
   set, and gives the SuperAdmin a random password — printed once by the seed —
   unless `PLATFORM_SEED_PASSWORD` is set. Set `PLATFORM_SEED_PASSWORD` in every
   real deployment.

   **Portal accounts.** Every student and teacher gets an account automatically when their record is created. The username is the student/teacher ID; the initial password is the guardian mobile (students) or the person's own mobile (teachers). They change it after signing in. For records created before this, run `npx tsx scripts/backfill-accounts.ts` or use *Users → Create missing accounts*.

---

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | HS256 signing secret for session cookies |
| `NEXT_PUBLIC_ROOT_DOMAIN` | Apex host used for subdomain routing (`lvh.me:3000` in dev) |
| `NEXT_PUBLIC_APP_NAME` | Display name |
| `PLATFORM_SEED_EMAIL` / `PLATFORM_SEED_PASSWORD` | Initial SuperAdmin seed. Set the password in every real deployment |
| `SEED_DEMO` | `true` to create the demo and trial projects in a production build |

---

## Architecture notes

### Tenancy & routing

- One deployment, one database, every tenant row carries `projectId`.
- Apex host = SuperAdmin only. `<slug>.<root-domain>` = tenant; middleware rewrites requests to `src/app/t/[project]/…` while the browser URL stays clean.
- `tenantDb(projectId)` wraps Prisma and injects `projectId` into list/aggregate queries and creates as defence in depth; every action also scopes explicitly.
- The tenant layout verifies the session's `projectId` matches the resolved project, so a copied cookie cannot cross tenants.
- Suspended/archived projects fail fast in the tenant layout and show a billing notice.

### Auth & RBAC

- Two isolated JWT cookie realms: `cv_platform` and `cv_tenant`.
- Tenant roles: `ADMIN`, `PRINCIPAL`, `TEACHER`, `STUDENT`, `EXAM_COMMITTEE`, `LIBRARIAN`, `OFFICE_CLERK`.
- 29 permission modules × view/add/edit/delete in `RolePermission`, seeded with a default matrix for every role; all server actions call `requireActionPermission`.

### Quotas

- The SuperAdmin sets student/teacher quotas on the subscription; invoices are calculated from sold seats, not current usage.
- `assertQuota()` blocks student/teacher creation (and reactivation) with `QuotaExceededError`; the tenant UI shows usage meters and offers a quota-increase request that the SuperAdmin can approve.

### Grading

- Component conversion: `raw / componentTotal × convertTo` when configured.
- Individual passing fails the subject if any enabled component is below its pass mark.
- Grade bands: ≥80 A+ 5.00 · ≥70 A 4.00 · ≥60 A- 3.50 · ≥50 B 3.00 · ≥40 C 2.00 · ≥pass D 1.00 · else F 0.00.
- 4th subject: excluded from the GPA divisor; adds `max(0, mark−40)` to total and `max(0, GP−2.00)` to grade points; failing it does not fail the student.
- Bound (two-paper) subjects are summed into one GPA subject; any compulsory fail sets GPA 0.
- Merit order: pass first, GPA desc, total desc, roll asc.
- `tests/grading.test.ts` covers bands, conversions, individual passing, fourth subject, bound papers, absent and ranking.

### Fees

- Monthly bills are unique per student/month/year; generation creates invoice items, a debit ledger entry and increases the account balance.
- Manual payments create credit entries, update the invoice paid/status and reduce the balance; waivers reduce the invoice/account.
- Payments are invoice-allocated, so each payment settles a specific bill; overpayment is rejected.

---

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run db:push` | Sync Prisma schema to the database (dev) |
| `npm run db:seed` | Seed platform + demo tenants |
| `npm run db:studio` | Prisma Studio |

A baseline SQL migration is generated in `prisma/migrations/00000000000000_init/migration.sql` for production `prisma migrate deploy`; local development uses `db push`.

---

## Troubleshooting

- **`Jest worker encountered 2 child process exceptions` / dev 500s** — almost always two
  `next dev` processes sharing one `.next` directory, or a dev server running while
  `next build` writes the same folder. Stop every dev process, delete `.next`, then start one:

  ```bash
  taskkill /F /IM node.exe   # Windows: only if you have no other Node work running
  rm -rf .next
  npm run dev
  ```

  If port 3000 is busy, stop the old server instead of letting Next fall back to 3001 —
  two compilers must never share `.next`.
- **`prepared statement "sX" already exists`** — embedded Prisma Postgres proxy issue;
  keep `connection_limit=1&pgbouncer=true` in `DATABASE_URL` for local dev and restart
  `prisma dev`. Remove those parameters on a real PostgreSQL server.

## Deployment checklist

1. Managed PostgreSQL; set `DATABASE_URL` and apply the baseline migration (`prisma migrate deploy`).
2. Set a strong `AUTH_SECRET` and production `NEXT_PUBLIC_ROOT_DOMAIN` (e.g. `coachingverse.app`).
3. Wildcard DNS `*.coachingverse.app` + TLS.
4. Change all seeded passwords; create the real SuperAdmin.
5. Configure object storage for uploads (the local driver writes to `public/uploads`; S3 is the next hardening step).
6. Add rate limiting/reCAPTCHA on login before public launch.

