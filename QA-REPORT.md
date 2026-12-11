# Bloom — End-to-End QA Report

**Date:** 10 Dec 2026 · **Scope:** store (`masterecom-main`), API (`bloom-backend`), admin (`bloom-supervision`)
**Environment:** Windows 11, local dev servers (store :3000, API :4000, admin :5173), SQLite (`dev.db` for manual tests, `test.db` for automated tests)

> This report does not claim the software is bug-free. It records what was tested, what was found and fixed, and what is still open or could not be tested.

---

## 1. Summary

| Item | Result |
|---|---|
| Automated backend tests | **174 / 174 pass** (2 files; 154 added in `tests/qa.test.ts`) |
| Admin screens opened in the browser | **88 / 88** load with no crash, no error text and no failed API call |
| Store pages checked at mobile + tablet width | 12 pages × 2 widths, **all fit the screen after the fix** |
| Store links / images | 69 / 69 links OK, 78 / 78 images OK |
| Bugs found and fixed | **31** (5 high, 14 medium, 12 low) |
| Known issues left open | 14 (section 8) |
| Production builds | store `next build` ✅ · admin `tsc -b && vite build` ✅ · backend `tsc --noEmit` ✅ |
| Dependency audit (production) | store: 1 high left (zod 3, needs major upgrade) · API: 3 high left, all inside the Prisma CLI |

---

## 2. Architecture (as tested)

- **Store** — Next.js 15.5 (App Router) + React 19.2. Customer pages call `/api/store/*`, which Next proxies to the API. Sessions are httpOnly cookies.
- **API** — Express + Prisma 6 + SQLite, zod validation, JWT access tokens + rotating refresh tokens, role-based permissions (`module:view|manage`). Order lifecycle in `lifecycle.ts`; stock is reserved at `inventory_reserved`.
- **Admin** — Vite + React 18 + RTK Query. Permission-gated sidebar, generic resource screens (`resources.tsx`) plus custom screens for orders, inventory, finance and reports.
- **Integrations** — payment gateway, couriers, email, SMS, WhatsApp and outgoing webhooks are **simulated** in this build (no real provider keys).

---

## 3. Modules, pages and APIs tested

- **API (automated):** every GET list/detail route (63 paths) and every report type; auth (login, refresh, logout, 2FA, password change, lockout); role/permission matrix for 6 roles; create/update/delete on 14 resources; validation on 10 input forms; inventory adjustments and transfers; 8 full order journeys; settings; security headers, uploads, oversized bodies, SQL-injection-style and XSS-style input; database integrity.
- **Store (browser):** home, shop (filters, sort), product, quick view, compare, wishlist, cart, checkout (address, coupon, COD, GST and points display), success, account (orders, cancel, profile), sign up, OTP (wrong and right code), sign in, wrong password, sign out, protected-page redirect, FAQ, contact, search, brands, policies.
- **Admin (browser):** sign in (wrong and right password), dashboard, and all 88 screens in the menu, plus order, product and customer detail, account and notifications.

---

## 4. Test case table

### 4a. Automated (backend) — grouped

| ID range | Module | Scenario | Expected | Actual | Status |
|---|---|---|---|---|---|
| SMOKE-01…63 | All | GET every list/detail route and report type as owner | 200, valid JSON | 200 | PASS |
| AUTH-01…07 | Auth | Login ok/bad, refresh, logout, 2FA, password change, lockout after 8 failures | Correct status, tokens revoked | As expected | PASS |
| RBAC-* | Staff | Each role allowed / denied per module | 403 where not permitted | As expected | PASS |
| CRUD-* (14 resources) | Catalog, marketing, shipping, etc. | Create → read → update → delete | 201/200/204, data persisted | As expected | PASS |
| CRUD-ERR/DUP/BLOCK | Several | Missing id, duplicate SKU, delete in-use record | 404 / 400 / 409 | As expected | PASS |
| VAL-01…10 | Validation | Bad email, negative price, bad dates, etc. | 400/422 with field details | As expected | PASS |
| INV-01…02 | Inventory | Adjust and transfer stock | Movement logged, counts right | As expected | PASS |
| E2E-01…08 | Orders | Place → pay → confirm → reserve → pick → pack → ship → deliver; cancel; return; refund | Stock, totals, statuses consistent | As expected | PASS |
| SET-01…04 | Settings | Read and change settings | Saved and applied | As expected | PASS |
| SEC-01…06 | Security | Headers, HTML upload, oversized body, injection strings | Rejected safely | As expected | PASS |
| DB-T1…T4 | Database | Foreign keys, totals match lines, no orphans | Consistent | As expected | PASS |

### 4b. Manual browser tests

| ID | Module | Feature | Scenario | Expected | Actual | Status | Bug |
|---|---|---|---|---|---|---|---|
| UI-01 | Store | Sign up | Invalid fields | Inline errors | Shown | PASS | |
| UI-02 | Store | OTP | Wrong code, then right code | Rejected, then verified | As expected | PASS | |
| UI-03 | Store | Checkout | Submit without address | Error shown | Shown | PASS | |
| UI-04 | Store | Checkout | Add address after error | Error clears | Error stayed | FAIL → fixed | B-24 |
| UI-05 | Store | Checkout | Coupon BLOOM20 | Discount applied | Applied | PASS | |
| UI-06 | Store | Checkout | COD order BL10153 | Saved total = screen total | 5,348 / tax 816 match | PASS | |
| UI-07 | Store | Checkout | Points earned message | Matches server | 335 = 335 | PASS (after fix) | B-17 |
| UI-08 | Store | Orders | Cancel order | Status cancelled, stock back | As expected | PASS | |
| UI-09 | Store | Orders | Discount label | Shows all discounts | Called it "Coupon" | FAIL → fixed | B-25 |
| UI-10 | Store | Shop | Sort | Reorders products | Works | PASS | |
| UI-11 | Store | Quick view | Escape key closes | Closes | Did not close | FAIL → fixed | B-21 |
| UI-12 | Store | Compare bar | Hidden when empty | Fully hidden | Peeked on screen | FAIL → fixed | B-22 |
| UI-13 | Store | Address form | All states listed | 36 states/UTs | Partial list | FAIL → fixed | B-19 |
| UI-14 | Store | FAQ (mobile) | Page fits screen | No sideways scroll | 88 px overflow | FAIL → fixed | B-26 |
| UI-15 | Store | Sign out | Session ends | `/me` null, account APIs 401 | As expected | PASS | |
| UI-16 | Store | Protected page | Open `/account/orders` signed out | Redirect to sign-in with return link | As expected | PASS | |
| UI-17 | Store | Sign in | `next=https://example.com` | Stay on store | Would follow outside link | FAIL → fixed | B-27 |
| UI-18 | Store | Links / images | Crawl | All resolve | 69/69, 78/78 | PASS | |
| UI-19 | Store | Responsive | 12 pages at 375 and 768 px | No overflow | Home: decorative video/map clipped inside hidden-overflow box (not visible to user) | PASS | |
| UI-20 | Store | Footer | Company name | One full stop | "Ltd.." | FAIL → fixed | B-28 |
| AD-01 | Admin | Sign in | Wrong password | Error message | Shown | PASS | |
| AD-02 | Admin | Sign in | Correct password | Dashboard | Loaded | PASS | |
| AD-03 | Admin | All screens | Open 88 screens in a row | No crash / errors | Flash sales crashed | FAIL → fixed | B-29 |
| AD-04 | Admin | All screens | Re-run after fix | No crash / errors | 88/88 clean | PASS | |
| AD-05 | Admin | Print invoice | Same-state order | CGST + SGST | Correct after fix | PASS | B-14 |
| AD-06 | Admin | GST report | Home state | From GSTIN | Correct after fix | PASS | B-13 |

---

## 5. Bugs found and fixed

| # | Severity | Area | Problem | Root cause | Fix |
|---|---|---|---|---|---|
| B-01 | High | Staff login | Unlimited password guessing | No attempt limit | Lock for 15 min after 8 failures (login and 2FA) |
| B-02 | High | 2FA | 2FA secret could be reset without a code | Setup didn't check if 2FA was already on | Refuse setup while enabled |
| B-03 | High | Sessions | Old sessions stayed valid after password change / deactivation | Refresh tokens not revoked | Revoke other tokens on change, all on deactivate |
| B-04 | High | Uploads | HTML/script files could be uploaded as images (stored XSS) | Extension taken from file name, content not checked | Extension from type, magic-byte check, sandbox header |
| B-05 | High | Stock | Overselling while orders awaited reservation | Availability ignored placed-but-unreserved orders | Subtract unreserved demand |
| B-06 | Medium | API | 3 MB body returned 500 | Body-parser errors not mapped | Return 413 / 400 |
| B-07 | Medium | API | No security headers | Not set | nosniff, frame DENY, referrer policy |
| B-08 | Medium | Banners | End date before start accepted | No check | Validate dates |
| B-09 | Medium | Returns | Discount refunded wrongly | Discount split by count not value | Share by value |
| B-10 | Medium | Returns | Same items could be returned twice | Previous returns not subtracted | Exclude returned quantities (409) |
| B-11 | Medium | Checkout | Minimum order setting ignored | Not enforced | Enforced |
| B-12 | Medium | Checkout | Guest checkout setting ignored | Not enforced | 401 when off |
| B-13 | Medium | Tax | GST home state hard-coded to Karnataka | Constant | Taken from store GSTIN |
| B-14 | Medium | Tax | Invoice CGST/SGST vs IGST wrong | Same as B-13 | Server sends `intraState` |
| B-15 | Medium | Tax | Flat 18% for every product | Per-product rate ignored | Per-product rate; respects GST on/off |
| B-16 | Medium | Points | Admin could push a balance negative | No check | Refuse; 404 for unknown customer |
| B-17 | Medium | Points | Checkout promised different points than awarded | Store used its own formula | Uses store settings |
| B-18 | Medium | Seed data | Negative point balances | Seed order | Opening-balance top-up |
| B-27 | Medium | Sign in | Return link could send customers to another site (open redirect) | `next` used as-is | Only same-site paths allowed |
| B-19 | Low | Address | State lists incomplete (store and admin) | Partial lists | All 36 states/UTs |
| B-20 | Low | Exchanges | Exchange recorded a refund amount | Amount not zeroed | 0 for exchanges |
| B-21 | Low | Quick view | No Escape key, no dialog role | Missing | Added |
| B-22 | Low | Compare bar | Edge visible when hidden | Transform too short | Fully hidden |
| B-23 | Low | Return swap | Wrong line swapped | Index by position | Find by id |
| B-24 | Low | Checkout | Error stayed after adding address | Not cleared | Cleared on save |
| B-25 | Low | Orders | "Coupon" label included automatic discounts | Label | "Discounts (incl. coupon …)" |
| B-26 | Low | FAQ | Tabs pushed page wider than phone | Tab strip couldn't scroll | Sideways scroll for tabs |
| B-28 | Low | Footer | "Pvt. Ltd.." | Extra full stop | Trimmed |
| B-29 | Medium | Admin | Flash sales screen crashed after another list screen | Table showed previous screen's rows for a moment | Fresh table per screen; rows never shown from another address |
| B-30 | High | Dependencies | Next.js 15.1 / React 19.0 had critical advisories | Old versions | Next 15.5.29, React 19.2.9 |
| B-31 | Medium | Dependencies | PostCSS / effect advisories | Old transitive versions | Pinned postcss 8.5.34, effect 3.22.6 |

Every fix was retested, and the full regression (174 tests, builds, 88-screen admin pass) was run afterwards.

---

## 6. Security

- **Fixed:** B-01, B-02, B-03, B-04, B-07, B-27, B-30, B-31.
- **Checked and OK:** role permissions enforced server-side; passwords hashed; httpOnly cookies; injection-style strings stored as text and not executed; account APIs return 401 when signed out.
- **Open:**
  - The security settings `sessionHours`, `passwordMinLength`, `require2faForOwners` and `allowedIps` can be saved but have no effect.
  - zod 3 in the store has a high advisory (memory use on huge inputs), and fixing it needs zod 4. The store only uses zod for in-browser form checks.
  - `deepmerge-ts` inside the Prisma CLI needs Prisma 7. It's a build tool and never handles customer data.

## 7. Performance (dev mode, so production will be faster)

- `/api/store/bootstrap` median 50 ms (79 KB). Account and quote APIs 17–27 ms.
- Warm page loads: `/shop` ≈ 380 ms, `/product/1` ≈ 440 ms. A page's first visit in dev includes compile time (1–4 s), which isn't a real-user figure.
- First-load JS: 103 KB shared; checkout 149 KB; largest account pages 154–160 KB.
- Admin bundle: 468 KB main + 435 KB charts (charts load only on report screens).

## 8. Known issues left open (not fixed)

1. Security settings without effect (section 6).
2. Coupon usage count isn't given back when an order is cancelled.
3. Loyalty points aren't reversed when an order is returned.
4. Document numbers (invoices, credit notes) are count-based, so they can repeat if records are deleted.
5. Account pages re-fetch the same data more than needed.
6. Product images come from Unsplash (external host, licence and uptime risk).
7. "5% cashback on card payments" text has no matching feature.
8. Bottom-bar icon links have no accessible label for screen readers.
9. Shop sort order isn't kept in the URL.
10. SQLite isn't suitable for a multi-server production setup.
11. Remaining dependency advisories (section 6).
12. All integrations are simulated (section 9).
13. In `dev.db`, the product "Running Shoes" was set to ₹5 by an owner account. This is your data, so it was left unchanged.
14. In `dev.db`, 3 customers have negative point balances from old seed data. It was left untouched; fresh seeds are fixed (B-18).

## 9. Not tested (BLOCKED)

| Area | Reason |
|---|---|
| Real payment gateway, refunds to card | Simulated; no provider keys |
| Courier booking / live tracking | Simulated |
| Email, SMS, WhatsApp delivery | Simulated; codes returned in dev mode |
| Outgoing webhooks to real endpoints | No external receiver |
| Android / iOS apps | Not present in this repository |
| Load / concurrency testing at scale | No load-test environment |
| Production hosting, HTTPS, domain | Not deployed |
| Cross-browser (Safari, Firefox) | Only the built-in Chromium browser was available |

---

## 9a. API documentation (Swagger), added 11 Dec 2026

- **Swagger UI:** `http://localhost:4000/api/docs`
- **Raw OpenAPI 3.1 spec:** `/api/openapi.json`. Import it into Postman, or use it to generate a mobile client.
- **Coverage:** built from the running routes, so all 174 paths and 254 operations are listed and new routes appear automatically.
- **What each endpoint shows:**
  - the permission it needs, read from its guard;
  - the exact request rules for every CRUD resource, staff sign-in, checkout (quote and order) and customer account.
- **Other endpoints:** their bodies show as free-form JSON. They still validate, and a 422 lists each field rule.
- **Signing in from the docs:** `POST /api/auth/login` on the page applies the staff token automatically. Customer sign-in sets the session cookie.
- **Production:** the docs are off unless `API_DOCS=on`.
- **Tests:** DOC-01…07 in `tests/docs.test.ts`. 181 / 181 tests pass.
- **Observation:** staff notifications are one shared feed. Any role, Marketing included, sees order and stock alerts. Unchanged; flagged for review.

## 10. Files changed

- **API:**
  - `auth/routes.ts`
  - `staff/routes.ts`
  - `middleware/error.ts`
  - `storefront/routes.ts`
  - `system/routes.ts`
  - `app.ts`
  - `store/routes.ts`
  - `returns/routes.ts`
  - `payments/routes.ts`
  - `orders/routes.ts`
  - `customers/routes.ts`
  - `lib/constants.ts`
  - `prisma/seed.ts`
  - `package.json` (effect override)
  - new `tests/qa.test.ts`
- **Store:**
  - `lib/services/orders.js`
  - `lib/services/auth.js`
  - `lib/data/live.js`
  - `components/CheckoutClient.js`
  - `components/Success.js`
  - `components/account/Orders.js`
  - `components/AddressForm.js`
  - `components/QuickView.js`
  - `components/Auth.js`
  - `components/AuthFlows.js`
  - `components/Footer.js`
  - `app/bloom.css`
  - `app/store.css`
  - `package.json` (Next 15.5.29, React 19.2.9, postcss override)
- **Admin:**
  - `App.tsx`
  - `components/data/DataTable.tsx`
  - `pages/orders/Print.tsx`
  - `pages/Finance.tsx`
  - `pages/resources.tsx`

No layouts or styling were redesigned, and no features were removed.
