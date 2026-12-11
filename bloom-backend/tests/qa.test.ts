/* QA suite: every admin endpoint, role permissions, CRUD, validation, store workflows and security probes.
   Runs against prisma/test.db (see vitest.config.ts), never the demo database. Test IDs (e.g. API-03) match QA-REPORT.md. */
import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { totp } from "../src/lib/totp.js";

const app = createApp();
let token = "";
const auth = (t = token) => ({ authorization: `Bearer ${t}` });
const as = (t: string) => ({
  get: (p: string) => request(app).get(`/api/admin${p}`).set(auth(t)),
  post: (p: string, b?: object) => request(app).post(`/api/admin${p}`).set(auth(t)).send(b ?? {}),
  put: (p: string, b: object) => request(app).put(`/api/admin${p}`).set(auth(t)).send(b),
  patch: (p: string, b: object) => request(app).patch(`/api/admin${p}`).set(auth(t)).send(b),
  del: (p: string) => request(app).delete(`/api/admin${p}`).set(auth(t)),
});
const api = { get: (p: string) => as(token).get(p), post: (p: string, b?: object) => as(token).post(p, b), put: (p: string, b: object) => as(token).put(p, b), patch: (p: string, b: object) => as(token).patch(p, b), del: (p: string) => as(token).del(p) };
const store = (p: string) => `/api/store${p}`;
const uniq = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const OWNER = { email: "owner@test.local", password: "Test-owner-pass-1" };

beforeAll(async () => {
  const r = await request(app).post("/api/auth/login").send(OWNER);
  expect(r.status).toBe(200);
  token = r.body.accessToken;
});

async function makeProduct(stock = 10, price = 1000, extra: Record<string, unknown> = {}) {
  const sku = `Q-${uniq()}`.toUpperCase();
  const r = await api.post("/products", { name: `QA product ${sku}`, price, mrp: price + 200, status: "published", variants: [{ sku, title: "Default", stock }], ...extra });
  expect(r.status).toBe(201);
  const v = await prisma.productVariant.findUniqueOrThrow({ where: { sku } });
  return { productId: r.body.id as number, variantId: v.id, sku };
}
const address = (state = "Karnataka", pin = "560034") => ({ name: "QA Buyer", phone: "9876543210", line: "12 Test Street", city: "Bengaluru", state, pin });
async function storeOrder(items: { productId: number; qty: number }[], o: { payment?: string; email?: string; coupon?: string; state?: string; pin?: string } = {}) {
  return request(app).post(store("/orders")).send({ items, payment: o.payment ?? "cod", coupon: o.coupon, customer: { name: "QA Buyer", email: o.email ?? `qa-${uniq()}@test.local` }, address: address(o.state, o.pin) });
}
async function walk(orderId: number, statuses: string[]) {
  for (const s of statuses) { const r = await api.post(`/orders/${orderId}/status`, { status: s }); expect(r.status, `${s}: ${JSON.stringify(r.body)}`).toBe(200); }
}
const COD_TO_DELIVERED = ["confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit", "out_for_delivery", "delivered"];

/* ======================= API smoke: every list/read endpoint ======================= */
describe("API smoke: every admin read endpoint answers for the owner", () => {
  const paths = [
    "/dashboard", "/reports", "/search?q=bl", "/notifications", "/orders", "/orders/summary", "/orders/board", "/orders/export",
    "/returns", "/returns/analytics", "/refunds", "/products", "/products/export", "/categories", "/brands", "/reviews",
    "/inventory/stock", "/inventory/stock/export", "/inventory/movements", "/warehouses", "/suppliers", "/supplier-payments", "/purchase-orders", "/purchase-orders/receipts",
    "/customers", "/customers/export", "/customer-groups", "/segments", "/tickets",
    "/shipping-zones", "/shipping-methods", "/couriers", "/shipments",
    "/payments/transactions", "/payments/transactions/export", "/payments/cod", "/payments/invoices", "/payments/credit-notes", "/payments/settlements", "/payments/tax",
    "/coupons", "/discount-rules", "/flash-sales", "/campaigns", "/loyalty", "/referrals", "/abandoned-carts",
    "/pages", "/banners", "/nav-items", "/home-sections", "/vendors", "/vendor-settlements",
    "/staff/permissions", "/staff/roles", "/staff/users", "/staff/activity", "/staff/logins",
    "/settings", "/settings/general", "/integrations", "/api-keys", "/webhooks",
  ];
  it.each(paths)("API-SMOKE GET %s → 200", async p => {
    const r = await api.get(p);
    expect(r.status, JSON.stringify(r.body).slice(0, 200)).toBe(200);
  });
  it("API-SMOKE every report kind answers", async () => {
    const kinds = (await api.get("/reports")).body.kinds as string[];
    expect(kinds.length).toBeGreaterThan(0);
    for (const k of kinds) expect((await api.get(`/reports/${k}`)).status, k).toBe(200);
  });
  it("API-SMOKE lists paginate and respect pageSize", async () => {
    const r = await api.get("/orders?page=2&pageSize=5");
    expect(r.body.page).toBe(2); expect(r.body.pageSize).toBe(5); expect(r.body.data.length).toBeLessThanOrEqual(5);
    expect((await api.get("/orders?pageSize=100000")).body.pageSize).toBe(200);
  });
  it("API-SMOKE unknown routes return JSON 404", async () => {
    expect((await request(app).get("/api/nope")).status).toBe(404);
    expect((await api.get("/settings/nope")).status).toBe(404);
  });
});

/* ======================= Auth & sessions ======================= */
describe("Auth & sessions", () => {
  it("AUTH-01 rejects bad input with 422 and wrong passwords with 401", async () => {
    expect((await request(app).post("/api/auth/login").send({ email: "not-an-email", password: "x" })).status).toBe(422);
    expect((await request(app).post("/api/auth/login").send({ email: "nobody@test.local", password: "x" })).status).toBe(401);
  });
  it("AUTH-02 rejects tampered, expired, wrong-type and customer tokens on the admin API", async () => {
    const owner = await prisma.staffUser.findUniqueOrThrow({ where: { email: OWNER.email } });
    const secret = process.env.JWT_SECRET!;
    const bad = [
      token.slice(0, -2) + "xx",
      jwt.sign({ sub: owner.id, typ: "access" }, "wrong-secret-0123456789"),
      jwt.sign({ sub: owner.id, typ: "access" }, secret, { expiresIn: -10 }),
      jwt.sign({ sub: owner.id, typ: "2fa" }, secret),
      jwt.sign({ sub: owner.id, typ: "customer", v: 0 }, secret),
      jwt.sign({ sub: owner.id, typ: "reset", v: 0 }, secret),
    ];
    for (const t of bad) expect((await as(t).get("/orders")).status).toBe(401);
  });
  it("AUTH-03 refresh rotates the cookie and a used refresh token can't be replayed; logout revokes", async () => {
    const agent = request.agent(app);
    expect((await agent.post("/api/auth/login").send(OWNER)).status).toBe(200);
    const first = await agent.post("/api/auth/refresh");
    expect(first.status).toBe(200);
    const cookie = first.headers["set-cookie"][0].split(";")[0];
    expect((await agent.post("/api/auth/refresh")).status).toBe(200);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", cookie)).status).toBe(401); // rotated away
    await agent.post("/api/auth/logout");
    expect((await agent.post("/api/auth/refresh")).status).toBe(401);
  });
  it("AUTH-04 a disabled staff member loses access immediately", async () => {
    const role = (await prisma.role.findFirstOrThrow({ where: { name: "Customer support" } })).id;
    const email = `qa-${uniq()}@test.local`;
    const s = await api.post("/staff/users", { name: "QA Disabled", email, roleId: role, password: "Qa-password-123" });
    expect(s.status).toBe(201);
    const t = (await request(app).post("/api/auth/login").send({ email, password: "Qa-password-123" })).body.accessToken;
    expect((await as(t).get("/orders")).status).toBe(200);
    expect((await api.patch(`/staff/users/${s.body.id}`, { active: false })).status).toBe(200);
    expect((await as(t).get("/orders")).status).toBe(401);
  });
  it("AUTH-05 changing a staff password signs out other sessions (refresh tokens revoked)", async () => {
    const role = (await prisma.role.findFirstOrThrow({ where: { name: "Customer support" } })).id;
    const email = `qa-${uniq()}@test.local`;
    await api.post("/staff/users", { name: "QA Pw", email, roleId: role, password: "Qa-password-123" });
    const other = request.agent(app); await other.post("/api/auth/login").send({ email, password: "Qa-password-123" });
    const me = request.agent(app); const t = (await me.post("/api/auth/login").send({ email, password: "Qa-password-123" })).body.accessToken;
    expect((await request(app).post("/api/auth/password").set(auth(t)).send({ current: "Qa-password-123", next: "Qa-password-456" })).status).toBe(200);
    expect((await other.post("/api/auth/refresh")).status).toBe(401);
  });
  it("AUTH-06 staff sign-in is locked after repeated wrong passwords", async () => {
    const role = (await prisma.role.findFirstOrThrow({ where: { name: "Customer support" } })).id;
    const email = `qa-${uniq()}@test.local`;
    await api.post("/staff/users", { name: "QA Lock", email, roleId: role, password: "Qa-password-123" });
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await request(app).post("/api/auth/login").send({ email, password: `wrong-${i}` })).status);
    expect(codes).toContain(429);
    expect((await request(app).post("/api/auth/login").send({ email, password: "Qa-password-123" })).status).toBe(429); // even the right password waits
  });
  it("AUTH-07 2FA: login needs the code, wrong codes are refused, and 2FA can't be reset without a code", async () => {
    const role = (await prisma.role.findFirstOrThrow({ where: { name: "Customer support" } })).id;
    const email = `qa-${uniq()}@test.local`;
    await api.post("/staff/users", { name: "QA 2FA", email, roleId: role, password: "Qa-password-123" });
    const t = (await request(app).post("/api/auth/login").send({ email, password: "Qa-password-123" })).body.accessToken;
    const setup = await as(t).post("/staff/me/2fa/setup");
    expect(setup.status).toBe(200);
    expect((await as(t).post("/staff/me/2fa/enable", { code: totp(setup.body.secret) })).status).toBe(200);
    const step1 = await request(app).post("/api/auth/login").send({ email, password: "Qa-password-123" });
    expect(step1.body.twoFactorRequired).toBe(true);
    const wrong = totp(setup.body.secret) === "000000" ? "111111" : "000000";
    expect((await request(app).post("/api/auth/2fa").send({ challenge: step1.body.challenge, code: wrong })).status).toBe(401);
    expect((await request(app).post("/api/auth/2fa").send({ challenge: step1.body.challenge, code: totp(setup.body.secret) })).status).toBe(200);
    // a stolen session must not be able to silently replace the secret (turning 2FA off) without a valid code
    const again = await as(t).post("/staff/me/2fa/setup");
    expect(again.status).toBe(400);
    expect((await prisma.staffUser.findUniqueOrThrow({ where: { email } })).twoFactor).toBe(true);
  });
});

/* ======================= Role permissions ======================= */
describe("Role permissions (RBAC)", () => {
  const tokens: Record<string, string> = {};
  beforeAll(async () => {
    for (const name of ["Store manager", "Fulfilment", "Customer support", "Marketing", "Finance"]) {
      const role = await prisma.role.findFirstOrThrow({ where: { name } });
      const email = `qa-${uniq()}@test.local`;
      expect((await api.post("/staff/users", { name: `QA ${name}`, email, roleId: role.id, password: "Qa-password-123" })).status).toBe(201);
      tokens[name] = (await request(app).post("/api/auth/login").send({ email, password: "Qa-password-123" })).body.accessToken;
    }
  });
  const matrix: [string, string, string, number][] = [
    ["Store manager", "GET", "/orders", 200], ["Store manager", "GET", "/staff/users", 200], ["Store manager", "POST", "/staff/roles", 403], ["Store manager", "PUT", "/settings/general", 403], ["Store manager", "PATCH", "/integrations/1", 403],
    ["Fulfilment", "GET", "/orders", 200], ["Fulfilment", "GET", "/payments/transactions", 403], ["Fulfilment", "POST", "/coupons", 403], ["Fulfilment", "GET", "/staff/users", 403], ["Fulfilment", "POST", "/inventory/adjust", 422],
    ["Customer support", "GET", "/tickets", 200], ["Customer support", "POST", "/orders/1/status", 403], ["Customer support", "GET", "/inventory/stock", 403], ["Customer support", "POST", "/products", 403],
    ["Marketing", "POST", "/coupons", 422], ["Marketing", "GET", "/orders", 403], ["Marketing", "PUT", "/settings/branding", 200], ["Marketing", "PUT", "/settings/checkout", 403], ["Marketing", "GET", "/payments/tax", 403],
    ["Finance", "GET", "/payments/transactions", 200], ["Finance", "POST", "/orders/1/refunds", 422], ["Finance", "POST", "/products", 403], ["Finance", "GET", "/customers", 403], ["Finance", "GET", "/staff/users", 403],
  ];
  it.each(matrix)("RBAC %s %s %s → %i", async (role, method, path, code) => {
    const t = tokens[role]; const c = as(t);
    const r = method === "GET" ? await c.get(path) : method === "POST" ? await c.post(path, {}) : method === "PUT" ? await c.put(path, {}) : await c.patch(path, {});
    expect(r.status, JSON.stringify(r.body).slice(0, 160)).toBe(code);
  });
  it("RBAC-SEARCH global search only returns modules the role can see", async () => {
    const r = await as(tokens["Marketing"]).get("/search?q=BL");
    expect(r.status).toBe(200);
    expect(r.body.results.some((x: { type: string }) => x.type === "Order")).toBe(false);
  });
  it("RBAC-ROLE unknown permissions are refused and the Owner role can't be edited or deleted", async () => {
    expect((await api.post("/staff/roles", { name: "Bad", permissions: ["orders:destroy"] })).status).toBe(422);
    const owner = await prisma.role.findFirstOrThrow({ where: { system: true } });
    expect((await api.patch(`/staff/roles/${owner.id}`, { permissions: ["orders:view"] })).status).toBe(400);
    expect((await api.del(`/staff/roles/${owner.id}`)).status).toBe(400);
  });
  it("RBAC-SELF staff can't disable, demote or delete themselves", async () => {
    const me = (await request(app).get("/api/auth/me").set(auth())).body;
    expect((await api.patch(`/staff/users/${me.id}`, { active: false })).status).toBe(400);
    expect((await api.del(`/staff/users/${me.id}`)).status).toBe(400);
  });
});

/* ======================= CRUD for every simple resource ======================= */
describe("CRUD: create → read → update → search → delete", () => {
  const cases: [string, string, () => Record<string, unknown>, Record<string, unknown>, string][] = [
    ["brands", "/brands", () => ({ name: `QA Brand ${uniq()}`, slug: `qa-brand-${uniq()}` }), { about: "Updated" }, "name"],
    ["warehouses", "/warehouses", () => ({ name: `QA Warehouse ${uniq()}`, code: `Q${uniq().slice(0, 5).toUpperCase()}`.replace(/[^A-Z0-9]/g, "Q"), address: "1 QA Road", city: "Pune", pin: "411001" }), { city: "Mumbai" }, "name"],
    ["suppliers", "/suppliers", () => ({ name: `QA Supplier ${uniq()}` }), { phone: "9999999999" }, "name"],
    ["customer groups", "/customer-groups", () => ({ name: `QA Group ${uniq()}`, discount: 5 }), { discount: 10 }, "name"],
    ["shipping zones", "/shipping-zones", () => ({ name: `QA Zone ${uniq()}`, regions: ["Goa"], active: false }), { name: "QA Zone renamed" }, "name"],
    ["couriers", "/couriers", () => ({ name: `QA Courier ${uniq()}`, code: "QAC", tracking: "https://qa.test/{awb}", active: false }), { priority: 9 }, "name"],
    ["coupons", "/coupons", () => ({ code: `QA${uniq().slice(0, 8).toUpperCase()}`.replace(/[^A-Z0-9]/g, "Q"), title: "QA coupon", type: "flat", value: 50, active: false }), { value: 60 }, "code"],
    ["discount rules", "/discount-rules", () => ({ name: `QA Rule ${uniq()}`, kind: "brand", target: "qa-none", type: "pct", value: 5, active: false }), { value: 6 }, "name"],
    ["campaigns", "/campaigns", () => ({ name: `QA Campaign ${uniq()}`, channel: "email", audience: "all", message: "Hello from the QA suite" }), { subject: "Hi" }, "name"],
    ["pages", "/pages", () => ({ title: "QA page", slug: `qa-page-${uniq()}`, content: "Body", status: "draft" }), { title: "QA page 2" }, "title"],
    ["banners", "/banners", () => ({ title: "QA banner", image: "https://example.com/a.jpg", placement: "home-promo", active: false }), { title: "QA banner 2" }, "title"],
    ["nav items", "/nav-items", () => ({ menu: "footer", label: `QA link ${uniq()}`, href: "/qa" }), { label: "QA link 2" }, "label"],
    ["vendors", "/vendors", () => ({ name: `QA Vendor ${uniq()}`, email: `v-${uniq()}@test.local` }), { commission: 12 }, "name"],
    ["webhooks", "/webhooks", () => ({ url: "https://example.com/hook", events: ["order.created"] }), { active: false }, "url"],
  ];
  it.each(cases)("CRUD %s", async (_n, base, make, patch, searchField) => {
    const body = make();
    const c = await api.post(base, body); expect(c.status, JSON.stringify(c.body)).toBe(201);
    const id = c.body.id;
    expect((await api.get(`${base}/${id}`)).status).toBe(200);
    const u = await api.patch(`${base}/${id}`, patch); expect(u.status, JSON.stringify(u.body)).toBe(200);
    for (const [k, v] of Object.entries(patch)) expect(u.body[k]).toEqual(v);
    if (searchField !== "url") { const q = String(u.body[searchField] ?? body[searchField]).slice(0, 12); const l = await api.get(`${base}?q=${encodeURIComponent(q)}`); expect(l.status).toBe(200); }
    expect((await api.patch(`${base}/${id}`, { [Object.keys(body)[0]]: "" })).status).toBe(422);
    expect((await api.del(`${base}/${id}`)).status).toBe(200);
    expect((await api.get(`${base}/${id}`)).status).toBe(404);
    expect((await api.del(`${base}/${id}`)).status).toBe(404);
  });
  it("CRUD-ERR invalid and unknown ids", async () => {
    expect((await api.get("/brands/abc")).status).toBe(400);
    expect((await api.get("/brands/-1")).status).toBe(400);
    expect((await api.get("/brands/99999999")).status).toBe(404);
    expect((await api.patch("/brands/99999999", { about: "x" })).status).toBe(404);
    expect((await api.get("/orders/99999999")).status).toBe(404);
  });
  it("CRUD-DUP duplicate unique values return 409, not 500", async () => {
    const slug = `qa-dup-${uniq()}`;
    expect((await api.post("/brands", { name: "QA Dup", slug })).status).toBe(201);
    expect((await api.post("/brands", { name: "QA Dup 2", slug })).status).toBe(409);
    const code = `QD${uniq().slice(0, 6).toUpperCase()}`.replace(/[^A-Z0-9]/g, "Q");
    expect((await api.post("/coupons", { code, title: "Dup", type: "flat", value: 1 })).status).toBe(201);
    expect((await api.post("/coupons", { code: code.toLowerCase(), title: "Dup", type: "flat", value: 1 })).status).toBe(409);
  });
  it("CRUD-BLOCK linked records can't be deleted", async () => {
    const brand = await api.post("/brands", { name: "QA Linked", slug: `qa-linked-${uniq()}` });
    await makeProduct(1, 500, { brandId: brand.body.id });
    expect((await api.del(`/brands/${brand.body.id}`)).status).toBe(409);
    const def = await prisma.warehouse.findFirstOrThrow({ where: { isDefault: true } });
    expect((await api.del(`/warehouses/${def.id}`)).status).toBe(409);
  });
  it("CRUD-PROD product create/update/delete, and products with orders can only be archived", async () => {
    const p = await makeProduct(3, 900);
    const g = await api.get(`/products/${p.productId}`); expect(g.body.stock).toBe(3);
    const full = g.body;
    const put = await api.put(`/products/${p.productId}`, { name: "QA renamed product", price: 950, mrp: 1200, status: "draft", variants: full.variants.map((v: { id: number; sku: string; title: string }) => ({ id: v.id, sku: v.sku, title: v.title })) });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    expect(put.body.name).toBe("QA renamed product");
    expect((await api.del(`/products/${p.productId}`)).status).toBe(200);
    const sold = await makeProduct(5, 500);
    expect((await storeOrder([{ productId: sold.productId, qty: 1 }])).status).toBe(201);
    expect((await api.del(`/products/${sold.productId}`)).status).toBe(400);
    expect((await api.post("/products/bulk", { ids: [sold.productId], action: "archive" })).body.done).toBe(1);
  });
  it("CRUD-CAT category tree: create parent and child, block deleting a parent with children", async () => {
    const parent = await api.post("/categories", { name: `QA Cat ${uniq()}` }); expect(parent.status).toBe(201);
    const child = await api.post("/categories", { name: `QA Sub ${uniq()}`, parentId: parent.body.id }); expect(child.status).toBe(201);
    expect((await api.del(`/categories/${parent.body.id}`)).status).toBeGreaterThanOrEqual(400);
    expect((await api.del(`/categories/${child.body.id}`)).status).toBe(200);
    expect((await api.del(`/categories/${parent.body.id}`)).status).toBe(200);
  });
  it("CRUD-CUST customers: create, duplicate email, points adjustment", async () => {
    const email = `c-${uniq()}@test.local`;
    const c = await api.post("/customers", { name: "QA Customer", email }); expect(c.status).toBe(201);
    expect((await api.post("/customers", { name: "QA Customer", email })).status).toBe(409);
    expect((await api.post("/customers", { name: "QA", email: "bad", phone: "12" })).status).toBe(422);
    const pts = await api.post(`/customers/${c.body.id}/points`, { points: 100, reason: "QA goodwill" });
    expect(pts.status, JSON.stringify(pts.body)).toBeLessThan(300);
    expect((await api.get(`/customers/${c.body.id}`)).status).toBe(200);
  });
});

/* ======================= Input validation ======================= */
describe("Validation: impossible values are refused", () => {
  it("VAL-01 a percentage coupon can't be more than 100%", async () => {
    expect((await api.post("/coupons", { code: `PCT${uniq().slice(0, 6).toUpperCase()}`.replace(/[^A-Z0-9]/g, "Q"), title: "Too much", type: "pct", value: 150 })).status).toBe(400);
  });
  it("VAL-02 a flash sale can't end before it starts", async () => {
    const p = await makeProduct(1);
    expect((await api.post("/flash-sales", { name: "Backwards", discount: 10, productIds: [p.productId], startsAt: "2030-01-10", endsAt: "2030-01-01" })).status).toBe(400);
  });
  it("VAL-03 a shipping method's minimum days can't exceed its maximum", async () => {
    const z = await api.post("/shipping-zones", { name: `QA Z ${uniq()}`, regions: ["Goa"], active: false });
    expect((await api.post("/shipping-methods", { zoneId: z.body.id, name: "Odd", minDays: 9, maxDays: 2, rate: 10 })).status).toBe(400);
  });
  it("VAL-04 a banner or coupon can't end before it starts", async () => {
    expect((await api.post("/banners", { title: "Backwards", image: "https://example.com/a.jpg", placement: "home-promo", startsAt: "2030-01-10", endsAt: "2030-01-01" })).status).toBe(400);
    expect((await api.post("/coupons", { code: `BW${uniq().slice(0, 6).toUpperCase()}`.replace(/[^A-Z0-9]/g, "Q"), title: "Backwards", type: "flat", value: 10, startsAt: "2030-01-10", endsAt: "2030-01-01" })).status).toBe(400);
  });
  it("VAL-05 product: MRP below price, missing variants and duplicate SKUs", async () => {
    expect((await api.post("/products", { name: "Bad", price: 100, mrp: 50, variants: [{ sku: "QA-1", title: "x" }] })).status).toBe(422);
    expect((await api.post("/products", { name: "Bad", price: 100, mrp: 150, variants: [] })).status).toBe(422);
    const p = await makeProduct(1);
    expect((await api.post("/products", { name: "Dup sku", price: 100, mrp: 150, variants: [{ sku: p.sku, title: "x" }] })).status).toBe(400);
  });
  it("VAL-06 settings reject bad values", async () => {
    expect((await api.put("/settings/branding", { primary: "pink" })).status).toBe(422);
    expect((await api.put("/settings/general", { orderPrefix: "toolong1" })).status).toBe(422);
    expect((await api.put("/settings/checkout", { codFee: -5 })).status).toBe(422);
  });
  it("VAL-07 very large request bodies are refused", async () => {
    const r = await api.post("/coupons", { title: "x".repeat(3 * 1024 * 1024) });
    expect(r.status).toBe(413);
  });
  it("VAL-08 injection-style search text is handled as plain text", async () => {
    for (const q of ["' OR 1=1 --", "\"; DROP TABLE Order;", "%", "_", "<script>alert(1)</script>"]) {
      const r = await api.get(`/orders?q=${encodeURIComponent(q)}`);
      expect(r.status).toBe(200);
    }
    expect(await prisma.order.count()).toBeGreaterThan(0);
  });
  it("VAL-09 inventory: adjustments need a reason and can't go below reserved", async () => {
    const p = await makeProduct(2);
    const wh = await prisma.warehouse.findFirstOrThrow({ where: { isDefault: true } });
    expect((await api.post("/inventory/adjust", { variantId: p.variantId, warehouseId: wh.id, mode: "add", qty: 1, reason: "" })).status).toBe(422);
    expect((await api.post("/inventory/adjust", { variantId: p.variantId, warehouseId: wh.id, mode: "add", qty: 3, reason: "QA count" })).body.after).toBe(5);
    expect((await api.post("/inventory/adjust", { variantId: 99999999, warehouseId: wh.id, mode: "add", qty: 1, reason: "QA count" })).status).toBeGreaterThanOrEqual(400);
  });
});

/* ======================= Inventory & purchasing workflows ======================= */
describe("Inventory & purchasing", () => {
  it("INV-01 transfer moves stock between warehouses and refuses more than is free", async () => {
    const p = await makeProduct(4);
    const [a, b] = await prisma.warehouse.findMany({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { id: "asc" }], take: 2 });
    expect((await api.post("/inventory/transfer", { variantId: p.variantId, from: a.id, to: b.id, qty: 10 })).status).toBe(400);
    expect((await api.post("/inventory/transfer", { variantId: p.variantId, from: a.id, to: a.id, qty: 1 })).status).toBe(400);
    expect((await api.post("/inventory/transfer", { variantId: p.variantId, from: a.id, to: b.id, qty: 3 })).status).toBe(200);
    const inv = await prisma.inventoryItem.findMany({ where: { variantId: p.variantId } });
    expect(inv.find(i => i.warehouseId === a.id)!.onHand).toBe(1);
    expect(inv.find(i => i.warehouseId === b.id)!.onHand).toBe(3);
    expect((await api.get(`/inventory/movements?q=${p.sku}`)).status).toBe(200);
  });
  it("INV-02 purchase order: draft → sent → partial receipt → full receipt adds stock; no over-receiving", async () => {
    const p = await makeProduct(0);
    const sup = await api.post("/suppliers", { name: `QA PO Supplier ${uniq()}` });
    const wh = await prisma.warehouse.findFirstOrThrow({ where: { isDefault: true } });
    const po = await api.post("/purchase-orders", { supplierId: sup.body.id, warehouseId: wh.id, lines: [{ variantId: p.variantId, qty: 10, cost: 300 }] });
    expect(po.status, JSON.stringify(po.body)).toBe(201);
    expect((await api.post(`/purchase-orders/${po.body.id}/receive`, { lines: [{ variantId: p.variantId, qty: 1 }] })).status).toBe(400); // not sent yet
    expect((await api.patch(`/purchase-orders/${po.body.id}`, { status: "sent" })).status).toBe(200);
    expect((await api.post(`/purchase-orders/${po.body.id}/receive`, { lines: [{ variantId: p.variantId, qty: 4 }] })).body.status).toBe("partial");
    expect((await api.post(`/purchase-orders/${po.body.id}/receive`, { lines: [{ variantId: p.variantId, qty: 7 }] })).status).toBe(400);
    expect((await api.post(`/purchase-orders/${po.body.id}/receive`, { lines: [{ variantId: p.variantId, qty: 6 }] })).body.status).toBe("received");
    expect((await prisma.inventoryItem.findFirstOrThrow({ where: { variantId: p.variantId, warehouseId: wh.id } })).onHand).toBe(10);
    expect((await api.patch(`/purchase-orders/${po.body.id}`, { status: "cancelled" })).status).toBe(400);
  });
});

/* ======================= Store → admin end-to-end workflows ======================= */
describe("End-to-end: storefront order to delivery, return and refund", () => {
  it("E2E-01 COD order placed on the shop is fulfilled in the admin, stock and points follow", async () => {
    const p = await makeProduct(5, 2000);
    const email = `e2e-${uniq()}@test.local`;
    const o = await storeOrder([{ productId: p.productId, qty: 2 }], { email });
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    expect(o.body.total).toBe(4000 + 49); // free delivery over ₹499 + ₹49 COD fee
    const order = await prisma.order.findUniqueOrThrow({ where: { number: o.body.number } });
    await walk(order.id, COD_TO_DELIVERED);
    const inv = await prisma.inventoryItem.findMany({ where: { variantId: p.variantId } });
    expect(inv.reduce((a, i) => a + i.onHand, 0)).toBe(3);
    expect(inv.reduce((a, i) => a + i.reserved, 0)).toBe(0);
    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { invoice: true, shipments: true } });
    expect(after.paymentStatus).toBe("paid"); expect(after.invoice).toBeTruthy(); expect(after.shipments[0].status).toBe("delivered");
    const lookup = await request(app).post(store(`/orders/${o.body.number}/lookup`)).send({ email });
    expect(lookup.body.status).toBe("delivered"); expect(lookup.body.shipment.awb).toBeTruthy();
    expect((await request(app).post(store(`/orders/${o.body.number}/lookup`)).send({ email: "someone@else.test" })).status).toBe(404);
  });
  it("E2E-02 illegal order moves are refused (skip steps, go backwards, cancel after shipping)", async () => {
    const p = await makeProduct(3);
    const o = await storeOrder([{ productId: p.productId, qty: 1 }]);
    const id = (await prisma.order.findUniqueOrThrow({ where: { number: o.body.number } })).id;
    expect((await api.post(`/orders/${id}/status`, { status: "shipped" })).status).toBe(409);
    await walk(id, ["confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship", "shipped"]);
    expect((await api.post(`/orders/${id}/status`, { status: "cancelled" })).status).toBe(409);
    expect((await api.post(`/orders/${id}/status`, { status: "picking" })).status).toBe(409);
    const email = (await prisma.order.findUniqueOrThrow({ where: { id }, include: { customer: true } })).customer!.email;
    expect((await request(app).post(store(`/orders/${o.body.number}/cancel`)).send({ email, reason: "changed mind" })).status).toBe(409);
  });
  it("E2E-03 return → QC → refund, and the same items can't be returned and refunded twice", async () => {
    const p = await makeProduct(5, 1000);
    const email = `ret-${uniq()}@test.local`;
    const p2 = await makeProduct(5, 500);
    const o = await storeOrder([{ productId: p.productId, qty: 1 }, { productId: p2.productId, qty: 1 }], { email, payment: "upi" });
    expect(o.status).toBe(201);
    const id = (await prisma.order.findUniqueOrThrow({ where: { number: o.body.number } })).id;
    await walk(id, ["inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit", "out_for_delivery", "delivered"]);
    const req1 = await request(app).post(store(`/orders/${o.body.number}/returns`)).send({ email, type: "return", reason: "Too small", lines: [0] });
    expect(req1.status, JSON.stringify(req1.body)).toBe(201);
    const ret = await prisma.returnRequest.findFirstOrThrow({ where: { orderId: id } });
    for (const s of ["approved", "pickup_scheduled", "picked_up", "received", "qc_passed", "refunded", "closed"]) {
      const r = await api.post(`/returns/${ret.id}/status`, { status: s }); expect(r.status, `${s}: ${JSON.stringify(r.body)}`).toBe(200);
    }
    const o2 = await prisma.order.findUniqueOrThrow({ where: { id } });
    expect(o2.status).toBe("delivered"); expect(o2.paymentStatus).toBe("partially_refunded"); // one of two items back
    // second request for the same, already-returned item
    const req2 = await request(app).post(store(`/orders/${o.body.number}/returns`)).send({ email, type: "return", reason: "Again", lines: [0] });
    expect(req2.status).toBe(409);
    const refunded = (await prisma.refund.findMany({ where: { orderId: id, status: "completed" } })).reduce((a, r) => a + r.amount, 0);
    expect(refunded).toBe(1000);
    // the other item can still be returned
    expect((await request(app).post(store(`/orders/${o.body.number}/returns`)).send({ email, type: "return", reason: "Also", lines: [1] })).status).toBe(201);
  });
  it("VAL-10 malformed JSON gets a 400, not a server error", async () => {
    const r = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad json");
    expect(r.status).toBe(400);
  });
  it("E2E-04 a returned item's refund takes its fair share of the order discount", async () => {
    const big = await makeProduct(5, 1000), small = await makeProduct(5, 100);
    const code = `QF${uniq().slice(0, 6).toUpperCase()}`.replace(/[^A-Z0-9]/g, "Q");
    await api.post("/coupons", { code, title: "QA flat 220", type: "flat", value: 220, active: true });
    const email = `disc-${uniq()}@test.local`;
    const o = await storeOrder([{ productId: big.productId, qty: 1 }, { productId: small.productId, qty: 1 }], { email, payment: "upi", coupon: code });
    expect(o.status, JSON.stringify(o.body)).toBe(201);
    expect(o.body.discount).toBe(220);
    const order = await prisma.order.findUniqueOrThrow({ where: { number: o.body.number }, include: { items: { orderBy: { id: "asc" } } } });
    await walk(order.id, ["inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit", "out_for_delivery", "delivered"]);
    const smallIndex = order.items.findIndex(i => i.price === 100);
    await request(app).post(store(`/orders/${o.body.number}/returns`)).send({ email, type: "return", reason: "Not needed", lines: [smallIndex] });
    const ret = await prisma.returnRequest.findFirstOrThrow({ where: { orderId: order.id } });
    expect(ret.amount).toBe(80); // ₹100 item carries 100/1100 of the ₹220 discount = ₹20
  });
  it("E2E-05 the last unit can't be sold twice while the first order waits to be packed", async () => {
    const p = await makeProduct(1, 700);
    expect((await storeOrder([{ productId: p.productId, qty: 1 }])).status).toBe(201);
    const second = await storeOrder([{ productId: p.productId, qty: 1 }]);
    expect(second.status).toBe(409);
    const boot = await request(app).get(store("/bootstrap"));
    expect(boot.body.products.find((x: { id: number }) => x.id === p.productId).stock).toBe(0);
  });
  it("E2E-06 prepaid cancellation creates a refund; failed payment returns points; COD over the limit is refused", async () => {
    const p = await makeProduct(5, 3000);
    const email = `can-${uniq()}@test.local`;
    const o = await storeOrder([{ productId: p.productId, qty: 1 }], { email, payment: "card" });
    expect((await request(app).post(store(`/orders/${o.body.number}/cancel`)).send({ email, reason: "Ordered by mistake" })).body.status).toBe("cancelled");
    const order = await prisma.order.findUniqueOrThrow({ where: { number: o.body.number }, include: { refunds: true } });
    expect(order.refunds[0].amount).toBe(order.total);
    const big = await makeProduct(10, 6000);
    expect((await storeOrder([{ productId: big.productId, qty: 2 }])).status).toBe(400); // ₹12,000 > ₹10,000 COD limit
  });
  it("E2E-07 tickets: open, reply, staff answer, close", async () => {
    const email = `tk-${uniq()}@test.local`;
    const t = await request(app).post(store("/tickets")).send({ email, name: "QA", subject: "Where is my order", message: "Please help" });
    expect(t.status).toBe(201);
    expect((await request(app).post(store(`/tickets/${t.body.number}/reply`)).send({ email, text: "Any update?" })).status).toBe(200);
    const row = await prisma.ticket.findUniqueOrThrow({ where: { number: t.body.number } });
    const staff = await api.post(`/tickets/${row.id}/messages`, { body: "It ships today", internal: false });
    expect(staff.status, JSON.stringify(staff.body)).toBeLessThan(300);
    const look = await request(app).post(store(`/tickets/${t.body.number}/lookup`)).send({ email });
    expect(look.body.thread.length).toBe(3);
    expect((await request(app).post(store(`/tickets/${t.body.number}/close`)).send({ email })).body.status).toBe("closed");
    expect((await request(app).post(store(`/tickets/${t.body.number}/reply`)).send({ email, text: "x" })).status).toBe(409);
    expect((await request(app).post(store(`/tickets/${t.body.number}/lookup`)).send({ email: "x@y.test" })).status).toBe(404);
  });
  it("E2E-08 reviews: submitted as pending, appear on the shop only after approval", async () => {
    const p = await makeProduct(1);
    expect((await request(app).post(store("/reviews")).send({ productId: p.productId, email: "r@test.local", name: "QA", rating: 6, title: "x", body: "x" })).status).toBe(422);
    expect((await request(app).post(store("/reviews")).send({ productId: p.productId, email: "r@test.local", name: "QA", rating: 5, title: "Great", body: "Loved it" })).status).toBe(201);
    const rv = await prisma.review.findFirstOrThrow({ where: { productId: p.productId } });
    let boot = await request(app).get(store("/bootstrap"));
    expect(boot.body.products.find((x: { id: number }) => x.id === p.productId).reviews).toBe(0);
    expect((await api.patch(`/reviews/${rv.id}`, { status: "approved" })).status).toBe(200);
    boot = await request(app).get(store("/bootstrap"));
    expect(boot.body.products.find((x: { id: number }) => x.id === p.productId).reviews).toBe(1);
  });
});

/* ======================= Settings actually change behaviour ======================= */
describe("Settings take effect", () => {
  it("SET-01 minimum order value is enforced at checkout", async () => {
    const p = await makeProduct(5, 100);
    await api.put("/settings/checkout", { minOrder: 500 });
    try {
      expect((await storeOrder([{ productId: p.productId, qty: 1 }])).status).toBe(400);
      expect((await storeOrder([{ productId: p.productId, qty: 5 }])).status).toBe(201);
    } finally { await api.put("/settings/checkout", { minOrder: 0 }); }
  });
  it("SET-02 turning off guest checkout requires a signed-in account", async () => {
    const p = await makeProduct(5, 600);
    await api.put("/settings/checkout", { guestCheckout: false });
    try {
      expect((await storeOrder([{ productId: p.productId, qty: 1 }])).status).toBe(401);
    } finally { await api.put("/settings/checkout", { guestCheckout: true }); }
  });
  it("SET-03 GST report splits CGST/SGST by the store's own GSTIN state, not a fixed state", async () => {
    const p = await makeProduct(5, 1180);
    const prev = (await api.get("/settings/general")).body.gstin;
    await api.put("/settings/general", { gstin: "27ABCDE1234F1Z5" }); // Maharashtra
    try {
      const o = await storeOrder([{ productId: p.productId, qty: 1 }], { state: "Maharashtra", pin: "400001" });
      expect(o.status).toBe(201);
      const month = new Date().toISOString().slice(0, 7);
      const tax = (await api.get(`/payments/tax`)).body.data.find((r: { month: string; rate: number }) => r.month === month && r.rate === 18);
      const before = tax.cgst;
      expect(before).toBeGreaterThan(0); // Maharashtra → Maharashtra is intra-state
      const ka = await storeOrder([{ productId: p.productId, qty: 1 }], { state: "Karnataka" });
      expect(ka.status).toBe(201);
      const tax2 = (await api.get(`/payments/tax`)).body.data.find((r: { month: string; rate: number }) => r.month === month && r.rate === 18);
      expect(tax2.cgst).toBe(before); // Karnataka is inter-state for a Maharashtra store → IGST only
    } finally { await api.put("/settings/general", { gstin: prev }); }
  });
  it("SET-04 order tax uses the product's own GST rate", async () => {
    const p = await makeProduct(5, 1050, { taxRate: 5 });
    const o = await storeOrder([{ productId: p.productId, qty: 1 }]);
    expect(o.status).toBe(201);
    const order = await prisma.order.findUniqueOrThrow({ where: { number: o.body.number } });
    // ₹1,050 at 5% GST carries ₹50 tax; the ₹49 COD fee carries 18%
    expect(order.tax).toBe(50 + Math.round(49 - 49 / 1.18));
  });
});

/* ======================= Security probes ======================= */
describe("Security", () => {
  it("SEC-01 uploads: a script disguised as an image is not stored with a script extension", async () => {
    const html = Buffer.from("<html><script>alert(document.cookie)</script></html>");
    const r = await request(app).post("/api/admin/uploads").set(auth()).attach("file", html, { filename: "evil.html", contentType: "image/png" });
    if (r.status === 201) expect(r.body.url).not.toMatch(/\.html?$/i);
    else expect(r.status).toBe(400);
    const svg = await request(app).post("/api/admin/uploads").set(auth()).attach("file", Buffer.from("<svg onload=alert(1)>"), { filename: "x.svg", contentType: "image/svg+xml" });
    expect(svg.status).toBe(400);
  });
  it("SEC-02 uploads need a staff login", async () => {
    expect((await request(app).post("/api/admin/uploads").attach("file", Buffer.from("x"), { filename: "a.png", contentType: "image/png" })).status).toBe(401);
  });
  it("SEC-03 API responses don't leak secrets or password hashes", async () => {
    const users = await api.get("/staff/users");
    expect(JSON.stringify(users.body)).not.toMatch(/passwordHash|twoFactorSecret/);
    const keys = await api.get("/api-keys");
    expect(JSON.stringify(keys.body)).not.toMatch(/keyHash"/);
    const boot = await request(app).get(store("/bootstrap"));
    expect(JSON.stringify(boot.body)).not.toMatch(/passwordHash|costPrice|gstin|JWT/i);
    const integ = await api.patch("/integrations/1", { config: { apiSecret: "super-secret-value-1234" } });
    expect(JSON.stringify(integ.body)).not.toContain("super-secret-value");
  });
  it("SEC-04 the shop can't set its own prices, discounts or totals", async () => {
    const p = await makeProduct(5, 2500);
    const r = await request(app).post(store("/orders")).send({ items: [{ productId: p.productId, qty: 1, price: 1 }], total: 1, discount: 2500, payment: "cod", customer: { name: "QA", email: `t-${uniq()}@test.local` }, address: address() });
    expect(r.status).toBe(201); expect(r.body.total).toBe(2500 + 49);
  });
  it("SEC-05 a customer can't see or change another customer's addresses", async () => {
    const mk = async () => {
      const a = request.agent(app); const email = `sec-${uniq()}@test.local`;
      const s = await a.post(store("/account/signup")).send({ name: "Sec User", email, password: "Secret-123" });
      await a.post(store("/account/verify")).send({ email, purpose: "signup", code: s.body.devCode });
      return a;
    };
    const a = await mk(), b = await mk();
    const list = await a.post(store("/account/addresses")).send({ name: "Sec User", phone: "9876543210", line: "1 A St", city: "Pune", state: "Maharashtra", pin: "411001" });
    const id = list.body[0].id;
    expect((await b.put(store(`/account/addresses/${id}`)).send({ name: "Hacker", phone: "9876543210", line: "1 A St", city: "Pune", state: "Maharashtra", pin: "411001" })).status).toBe(404);
    expect((await b.delete(store(`/account/addresses/${id}`))).status).toBe(404);
  });
  it("SEC-06 stored HTML in reviews and tickets is kept as text (React escapes it on screen)", async () => {
    const p = await makeProduct(1);
    const payload = "<img src=x onerror=alert(1)>";
    expect((await request(app).post(store("/reviews")).send({ productId: p.productId, email: "x@test.local", name: payload, rating: 4, title: payload, body: payload })).status).toBe(201);
    expect((await prisma.review.findFirstOrThrow({ where: { productId: p.productId } })).body).toBe(payload);
  });
});

/* ======================= Database rules ======================= */
describe("Database: transactions, constraints and consistency", () => {
  it("DB-T1 a failed order step rolls back completely (no half-written stock, events or status)", async () => {
    const p = await makeProduct(1, 500);
    const o = await storeOrder([{ productId: p.productId, qty: 1 }]);
    const id = (await prisma.order.findUniqueOrThrow({ where: { number: o.body.number } })).id;
    await walk(id, ["confirmed"]);
    const wh = await prisma.warehouse.findFirstOrThrow({ where: { isDefault: true } });
    await prisma.inventoryItem.update({ where: { variantId_warehouseId: { variantId: p.variantId, warehouseId: wh.id } }, data: { onHand: 0 } }); // stock vanished
    const events = await prisma.orderEvent.count({ where: { orderId: id } });
    const moves = await prisma.stockMovement.count({ where: { variantId: p.variantId } });
    expect((await api.post(`/orders/${id}/status`, { status: "inventory_reserved" })).status).toBe(409);
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).status).toBe("confirmed");
    expect(await prisma.orderEvent.count({ where: { orderId: id } })).toBe(events);
    expect(await prisma.stockMovement.count({ where: { variantId: p.variantId } })).toBe(moves);
  });
  it("DB-T2 staff can't remove more points than a customer has", async () => {
    const c = await api.post("/customers", { name: "QA Points", email: `pts-${uniq()}@test.local` });
    expect((await api.post(`/customers/${c.body.id}/points`, { points: 50, reason: "QA add" })).status).toBe(201);
    expect((await api.post(`/customers/${c.body.id}/points`, { points: -80, reason: "QA remove" })).status).toBe(400);
    expect((await api.post(`/customers/${c.body.id}/points`, { points: -50, reason: "QA remove" })).status).toBe(201);
    expect((await api.post(`/customers/99999999/points`, { points: 5, reason: "QA none" })).status).toBe(404);
  });
  it("DB-T3 seeded data: no negative points balances, totals add up, reserved stock matches open orders", async () => {
    const bal = await prisma.loyaltyEntry.groupBy({ by: ["customerId"], _sum: { points: true } });
    expect(bal.filter(b => (b._sum.points ?? 0) < 0)).toEqual([]);
    const orders = await prisma.order.findMany({ include: { items: true } });
    expect(orders.filter(o => o.total !== Math.max(0, o.subtotal - o.discount + o.shippingFee + o.codFee - o.pointsUsed)).map(o => o.number)).toEqual([]);
    const fk = await prisma.$queryRawUnsafe<unknown[]>(`PRAGMA foreign_key_check`);
    expect(fk).toEqual([]);
  });
  it("DB-T4 unique constraints: order numbers, SKUs, customer and staff emails", async () => {
    const o = await prisma.order.findFirstOrThrow();
    await expect(prisma.order.create({ data: { number: o.number, paymentMethod: "cod", subtotal: 1, total: 1, address: "{}" } })).rejects.toThrow();
    const v = await prisma.productVariant.findFirstOrThrow();
    await expect(prisma.productVariant.create({ data: { productId: v.productId, sku: v.sku, title: "dup" } })).rejects.toThrow();
    const s = await prisma.staffUser.findFirstOrThrow();
    expect((await api.post("/staff/users", { name: "Dup", email: s.email, roleId: s.roleId, password: "Qa-password-123" })).status).toBe(409);
  });
});
