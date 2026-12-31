# Unitech Tradex — B2B Industrial Goods Portal

Welding electrodes, MIG wire, TIG wire and industrial consumables: a public
catalogue that turns browsing into a WhatsApp enquiry, plus a permission-based
staff portal behind it.

**Stack:** Next.js 16 (App Router) · TypeScript strict · Tailwind + shadcn/ui ·
**PostgreSQL 17 (plain, no Supabase)** · node-postgres · Zod · React Hook Form

---

## Quick start

```bash
npm install
npm run db:up                       # Postgres 17 in Docker on port 55432
cp .env.example .env.local          # then set SESSION_SECRET (see below)
npm run setup                       # migrate + seed (4 categories, 12 SKUs, 4 users)
npm run dev
```

Open **http://localhost:3000**.

### SESSION_SECRET

Sign-in cookies are HMAC-signed. Generate one:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Paste it into `.env.local` as `SESSION_SECRET=…`. In development a built-in
fallback is used if you skip this; in production the app refuses to start
without a real one.

### No database? It still runs.

With `DATABASE_URL` unset the app serves the same 12 SKUs from an in-memory
store, so `npm run dev` works on a clean checkout. Sign-in is disabled in that
mode: there is nowhere to verify a password. To browse the portal without a
database, set `NEXT_PUBLIC_DEMO_MODE=true` and use the Demo Role Switcher.

---

## Signing in

| Role | Email | Password | Lands on | Can do |
|---|---|---|---|---|
| Owner | `hitesh@unitechtradex.com` | `Owner@12345` | `/admin` — Dashboard | Everything: pricing, staff, settings, audit, CSV import |
| Sales | `sales@unitechtradex.com` | `Sales@12345` | `/admin/inquiries` — Pipeline | Products, specs, pricing, enquiry pipeline |
| Warehouse | `store@unitechtradex.com` | `Store@12345` | `/admin/stock` — Stock Control | Stock status and quantity only |
| Buyer | `buyer@deccanfab.in` | `Buyer@12345` | `/` — Storefront | Published catalogue |

> Demo passwords. Change them with `npm run db:passwd <email>` before this is
> reachable from the internet.

### Where each role lands

Signing in does not drop everyone on the same screen. `homePathFor(role)` in
`src/lib/permissions/index.ts` is the single source of truth, used by the
sign-in redirect, by `/login` when an already-signed-in user opens it, and by
the **Admin** button in the storefront header — so all three agree.

A landing path is only used if the role still holds the capability that screen
requires; otherwise it falls back to `/admin`, and then to `/`. Change the role
matrix and the landing screens follow it instead of bouncing through redirects.

Every screen stays reachable from the sidebar as before — only the opening
screen differs.

### Your profile

Every signed-in person has **Your Profile** in the sidebar (`/admin/profile`),
where they change their own name, sign-in email and password. Nothing there
touches a role.

- The **name** saves on its own — asking for a password to correct a typo
  teaches people to type it into any box that asks.
- The **email** is the sign-in identity, so changing it costs the current
  password, and the session cookie is reissued with the new address.
- The **password** needs the current one, so a stolen session is not enough to
  take an account over. Saving it stamps `password_changed_at`, and
  `getActor` then refuses every cookie issued before that instant — so the
  change signs the person out of every other device while this browser stays
  in. Sessions are stateless signed cookies, so there is no session table to
  delete from; the timestamp does the same job.

The Owner additionally gets **Edit** on each row of Staff & Roles, to correct
someone's name or email and to set a new password when they are locked out —
which is what `npm run db:passwd` used to be needed for. An Owner cannot set
their *own* password there; that goes through Your Profile, where the current
password is required.

> **Why `guard_self_user_update` exists.** `user_roles_touch_login` lets any
> signed-in user UPDATE their own row — it has to, so recording a sign-in does
> not need owner rights. A policy chooses *rows*, never *columns*, so that
> grant covered `role` as much as `last_login_at`. No code wrote it, so the
> hole was unreachable; a profile form makes it reachable. The trigger in
> `0004_profile.sql` closes it at the table, where it also holds for `psql`.
> `npm run verify:rls` proves it both ways.

### Demo Role Switcher (off)

`NEXT_PUBLIC_DEMO_MODE=false` is the default. Set it to `true` and a bar pins
itself to the bottom of every page, letting anyone view the portal as owner,
sales, warehouse or guest with no password. That is an authentication bypass,
so it belongs in a sales demo and nowhere else. Switching it off removes the
bypass itself, not just the bar: `getActor` ignores the cookie and
`setDemoRole` refuses to write it.

---

## Permissions

Three layers, each independent. Defeating one still leaves the other two.

1. **UI** — `can(role, capability)` hides what a role may not do.
2. **Server Action** — `assertCan(role, capability)` refuses the mutation even
   when the request is forged by hand (no browser involved).
3. **Postgres RLS** — policies in `db/migrations/0002_rls.sql` refuse the
   statement itself.

Code never branches on a role string. It asks for a **capability**
(`price.view`, `stock.update`, `user.manage`, …); the matrix lives in
`src/lib/permissions/index.ts`.

Prices are stripped **server-side before serialization** (`redactProduct`), so a
warehouse user's page payload contains no `price`, `price_min`, `price_max` or
`price_visibility` field at all — not a hidden one.

### How RLS knows who is asking

Plain Postgres has no `auth.uid()`. Every query runs inside a transaction that
sets three transaction-local settings:

```sql
set_config('app.user_id',    '<uuid>', true)
set_config('app.user_email', '<email>', true)
set_config('app.user_role',  '<role>',  true)
```

`app_user_id()` / `app_role()` read them, and the policies read those. Because
`SET LOCAL` dies with the transaction, a pooled connection can never carry one
caller's identity into the next request. See `withActor()` in `src/lib/db/index.ts`.

**A superuser bypasses RLS.** If you connect as `postgres`, the policies are
inert. Create the unprivileged role and use it:

```bash
APP_DB_PASSWORD=<secret> npm run db:approle
# then set DATABASE_URL=postgresql://unitech_app:<secret>@localhost:55432/unitech_tradex
# and ADMIN_DATABASE_URL=postgresql://postgres:…   (migrations only)
```

`npm run db:status` tells you which you are connected as.

### The session cookie carries no role

`utx_session` holds the user id, email and an expiry — never the role. The role
is read from `user_roles` on every request, so revoking access takes effect on
the next page load rather than when a token happens to expire.

---

## WhatsApp enquiry flow

The commercial point of the site. `src/lib/whatsapp/index.ts` is pure and
isomorphic — no DOM, no database, unit-testable.

1. Buyer taps **Inquire on WhatsApp** (single SKU) or opens the **RFQ cart**
   (multi-SKU).
2. An optional modal collects quantity, unit, name, company, city. Skippable.
3. **The lead is written to `inquiries` before WhatsApp opens**, with status
   `whatsapp_initiated`. If the buyer never sends the message, the lead still
   exists. This is the whole reason the flow is a Server Action rather than a
   plain link.
4. A formatted message opens in WhatsApp: greeting, each line with category,
   grade, size, packaging and quantity, product URLs, buyer details, and a
   closing request for best price, stock and GST.

Anonymous visitors can **insert** into `inquiries` and cannot **read** it. That
is why `createInquiry` generates the row id in Node instead of using
`returning *` — Postgres applies the SELECT policy to a `RETURNING` clause.

The WhatsApp number is never hardcoded; the owner edits it at
`/admin/settings`.

---

## Owner-only controls — `/admin/settings`

- Show prices publicly · global default (exact / range / on request)
- Exact stock quantity vs. an In Stock / Low / On Order badge
- Require sign-in before a PDF datasheet downloads
- Require buyer name and phone before WhatsApp opens
- WhatsApp number, greeting, floating-button toggle
- **Bulk importer** — drag a CSV or JSON file (IndiaMART column names work).
  Two phases: a preview that validates and reports per-row errors, then a
  commit that re-validates server-side. The preview is never trusted.

Price visibility resolves **per-SKU → per-category → global**, so one SKU can be
"on request" while its category shows ranges.

---

## Audit log

Append-only. There is no UPDATE or DELETE policy on `audit_logs`, and two
`DO INSTEAD NOTHING` rules block both even for the table owner.

Price, stock, publish, role and settings changes are recorded by **database
triggers**, not application code — so an edit made directly in `psql`, outside
this portal, is logged too. The application adds only what Postgres cannot
infer: deletes, bulk imports and enquiry pipeline moves.

---

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Dev server on :3000 |
| `npm run build` / `start` | Production build and serve |
| `npm run db:up` / `db:down` | Start / remove the Postgres container |
| `npm run db:migrate` | Apply `db/migrations/*.sql` (tracked, idempotent) |
| `npm run db:seed` | Catalogue + staff accounts |
| `npm run db:reset` | Drop schema, migrate, seed |
| `npm run db:status` | Migrations, row counts, RLS state, superuser warning |
| `npm run db:approle` | Create the unprivileged `unitech_app` role |
| `npm run db:passwd <email>` | Set or reset a password |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run verify` | Pure logic + RLS enforcement |
| `npm run verify:all` | Everything, including HTTP and auth (needs a running server) |
| `npm run gen:all` | Regenerate product SVGs, PDF datasheets and `db/seed.sql` |

`db/seed.sql` is **generated** from `src/lib/data/seed-data.ts` by
`npm run gen:seed`, so the SQL seed and the in-memory demo store cannot drift.
Edit the TypeScript, not the SQL.

---

## Verification

Four suites, all runnable against a real database:

| Suite | Checks |
|---|---|
| `verify:core` | 30 assertions over `lib/whatsapp` and `lib/permissions` |
| `verify:rls` | 37 checks that Postgres refuses what the UI hides — run as the **non-superuser** role, every check rolled back |
| `verify:http` | Routes, catalogue filters, price visibility, the RBAC route matrix, and price redaction in the raw RSC payload |
| `verify:auth` | Real scrypt sign-in, cookie shape, account-enumeration timing, forged cookies, and Server Actions POSTed directly with the UI bypassed |

```bash
npm run build && npm start &
npm run verify:all
```

---

## Project layout

```
db/
  migrations/0001_schema.sql    tables, enums, indexes, audit + guard triggers
  migrations/0002_rls.sql       row-level security policies
  migrations/0003_app_role.sql  unprivileged role (optional, recommended)
  seed.sql                      generated — do not edit
scripts/
  db.mjs                        migrate / seed / reset / status / passwd
  gen-*.mjs                     product images, datasheets, seed SQL
  verify-*.mjs                  the four suites above
src/
  actions/                      Server Actions — every mutation
  app/(storefront)/             public catalogue
  app/admin/                    staff portal
  components/{ui,storefront,admin}/
  lib/
    auth/                       session cookie, scrypt, actor resolution
    db/                         pool and withActor()
    permissions/                capability matrix, redaction
    whatsapp/                   message builder (pure)
    data/                       repository — Postgres or in-memory demo store
```

---

## Deploying

1. `NEXT_PUBLIC_DEMO_MODE=false` — removes the role switcher bypass.
2. `SESSION_SECRET` — 32+ random characters. The app refuses to start without it.
3. `DATABASE_URL` → the `unitech_app` role, not `postgres`. Add `?sslmode=require`.
4. `ADMIN_DATABASE_URL` → the privileged role, used only by `db:migrate`.
5. Change all four seeded passwords — from **Staff & Roles → Edit** in the
   portal, or `npm run db:passwd <email>` on the server.
6. `npm run db:migrate` — on every deploy, before starting the new build.
7. `NEXT_PUBLIC_SITE_URL` → the real origin. It defaults to
   `https://unitech-tradix.dev-build.in` in a production build, so set it only
   when the site moves.

   It is inlined at **build** time, not read at run time, so it has to be right
   in the environment running `next build`. Get it wrong and nothing looks
   broken: the site renders perfectly and every product link sent to a customer
   on WhatsApp points somewhere useless. `npm run verify:core` asserts a
   production build can never resolve it to localhost.
