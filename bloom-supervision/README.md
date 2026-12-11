# Bloom Supervision (admin)

The admin dashboard for running the Bloom store. It talks only to the API in `../bloom-backend`.

**Stack:** Vite, React 18, TypeScript, Tailwind v4, Redux Toolkit + RTK Query, React Hook Form + zod, Recharts, Lucide.

## Run it

Start the API first (see `../bloom-backend/README.md`), then:

```bash
npm install
npm run dev        # http://localhost:5173  (proxies /api to localhost:4000)
```

Sign in with the owner login from `../bloom-backend/.env`. You can also start both from the Claude app's preview: `api` and `admin` in `.claude/launch.json`.

## Layout

- `src/nav.ts`: the sidebar. Every item has a route in `src/App.tsx`, and items are hidden when the user's role lacks the permission.
- `src/components/data/DataTable.tsx`: one table for every list. It keeps its state in the URL and handles search, filters, tabs, sorting, paging, bulk actions, column choice and CSV export.
- `src/components/data/Resource.tsx` + `src/pages/resources.tsx`: config-driven list and edit screens for simple areas (brands, coupons, zones…).
- `src/pages/Settings.tsx`: every settings and storefront section is a field list.
- `src/pages/orders/Print.tsx`: printable invoice, shipping label and pick list (open in a new tab).

**Auth:**
- The access token is kept in memory only.
- An httpOnly refresh cookie restores the session on reload.
- A 401 response triggers one refresh attempt, then the request is retried.

**Look:** a dark icon rail, white rounded cards and a lavender accent. The store's brand colours (Storefront › Branding) colour the Bloom logo here and apply to the store.

Anything that would call an outside provider (payments, couriers, messages, webhooks) is marked as simulated in the UI.
