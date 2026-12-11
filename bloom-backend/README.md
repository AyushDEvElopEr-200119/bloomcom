# Bloom API (bloom-backend)

The API and database behind **Bloom Supervision** (the admin). The storefront in `../masterecom-main` is not connected to it yet.

**Stack:** Node, TypeScript, Express, Prisma 6, SQLite (one file, nothing to install), zod, JWT.

## Run it

```bash
npm install
npm run setup      # creates prisma/dev.db and fills it with demo data (skips if data exists)
npm run dev        # http://localhost:4000  (health check: /api/health)
```

**Sign in** to the admin with `SEED_OWNER_EMAIL` and `SEED_OWNER_PASSWORD` from `.env`. Other seeded staff have random passwords; reset them from Staff › Team members.

| Script | What it does |
|---|---|
| `npm run dev` | API with auto-reload |
| `npm run build` | type-check and compile to `dist/` |
| `npm test` | 11 API tests against a separate `prisma/test.db` |
| `npm run seed` | add demo data to an empty database |
| `npm run reset-demo` | **wipes** `dev.db` and re-seeds it |

## Layout

- `prisma/schema.prisma`: about 50 models (catalogue, inventory, orders, returns, payments, marketing, staff…)
- `src/modules/<area>/routes.ts`: one router per area, mounted under `/api/admin/*`
- `src/modules/orders/lifecycle.ts`: the order state machine. It reserves stock, deducts it on shipping, releases it on cancellation, and handles refunds.
- `src/lib/crud.ts`: generic list, get, create, update and delete for simple resources

**Lists** accept `?q=&status=&sort=&dir=&page=&pageSize=` and return `{ data, total, page, pageSize, pages }`.

**Permissions** have the form `module:view` or `module:manage`. Manage includes view, and `*` (Owner) grants everything.

## What is simulated

Payment gateways, couriers, email, SMS, WhatsApp and outbound webhooks are **not connected**. Their settings are saved, and any send or test action is recorded and marked "simulated". Shipping labels and AWB numbers are generated locally. Settlement fees are estimates.

To go to production:
- Switch `DATABASE_URL` and the Prisma provider to PostgreSQL.
- Set a strong `JWT_SECRET`.
- Set `CORS_ORIGINS`.

## Storefront connection (`/api/store`)
The B2C shop (`../masterecom-main`) reads and writes through this public API (no staff login). The shop proxies `/api/store/*` and `/uploads/*` to this server (`BLOOM_API_URL`, default `http://localhost:4000`).
- `GET /bootstrap`: published products (live stock), categories, brands, active coupons, branding and checkout settings.
- `POST /orders`: places an order. Prices, coupon, delivery fee, COD rules and stock are re-checked here. Payments are simulated.
- `POST /orders/:number/lookup | /cancel | /returns`: need the order number **and** the email it was placed with.
- `POST /reviews` (saved as pending), `POST /tickets`, `POST /tickets/:number/lookup | /reply | /close`.
- Writes are limited to 30 per minute per address.

If this server is down, the shop falls back to its built-in demo catalogue.

### What the shop takes from Supervision
Homepage sections (on/off, order, titles), banners (`home-hero`, `home-promo`), header and footer menus (footer links go under a column via "Footer column"), pages (policies, about, FAQ, and any page at `/pages/<slug>`), flash sales, automatic discount rules, shipping zones and methods (by PIN prefix, then state, then `*`), and SEO titles and descriptions.
`npm run content:import` copies the shop's built-in policy, FAQ and About text into Supervision once. It only fills pages that still hold placeholder text, so it is safe to run again.

### Shop customer accounts (`/api/store/account`)
Sign-up and password reset are confirmed with a 6-digit email code (only a hash is stored; 10 minutes, 5 tries). Passwords are stored as bcrypt hashes. The session is an httpOnly cookie on `/api/store`, valid 30 days; changing or resetting the password signs out other devices. 8 wrong passwords in 15 minutes pause sign-in for that email.
Signed-in customers keep addresses, wishlist, Bloom points and order history on the server, and can spend points at checkout (returned if the order is cancelled). Someone who ordered as a guest can create an account with the same email and keeps those orders.
**Email isn't connected yet:** outside production the API returns the code as `devCode` and the shop shows it, labelled "Test mode". In production no code is returned, so connect an email provider before going live.
