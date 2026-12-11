import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";

const app = createApp();
let token = "";
const auth = () => ({ authorization: `Bearer ${token}` });
const api = {
  get: (p: string) => request(app).get(`/api/admin${p}`).set(auth()),
  post: (p: string, b?: object) => request(app).post(`/api/admin${p}`).set(auth()).send(b ?? {}),
  put: (p: string, b: object) => request(app).put(`/api/admin${p}`).set(auth()).send(b),
};
const uniq = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

beforeAll(async () => {
  const r = await request(app).post("/api/auth/login").send({ email: "owner@test.local", password: "Test-owner-pass-1" });
  expect(r.status).toBe(200);
  token = r.body.accessToken;
});

/* creates a product with one variant and `stock` units in the default warehouse */
async function makeProduct(stock = 10, price = 1000) {
  const sku = `T-${uniq()}`.toUpperCase();
  const r = await api.post("/products", { name: `Test product ${sku}`, price, mrp: price + 200, status: "published", variants: [{ sku, title: "Default", stock }] });
  expect(r.status).toBe(201);
  const v = await prisma.productVariant.findUniqueOrThrow({ where: { sku } });
  return { productId: r.body.id as number, variantId: v.id, sku };
}
async function makeOrder(variantId: number, opts: { method?: string; qty?: number; price?: number; paid?: boolean } = {}) {
  const qty = opts.qty ?? 2, price = opts.price ?? 1000, total = qty * price;
  const prepaid = (opts.method ?? "cod") !== "cod";
  return prisma.order.create({ data: { number: `BLT${uniq()}`, paymentMethod: opts.method ?? "cod", paymentStatus: prepaid && opts.paid !== false ? "paid" : "pending", subtotal: total, total, address: JSON.stringify({ name: "Test", state: "Karnataka" }), items: { create: [{ variantId, sku: "x", name: "Test item", price, qty }] } } });
}
const stock = async (variantId: number) => { const w = await prisma.warehouse.findFirstOrThrow({ where: { isDefault: true } }); return prisma.inventoryItem.findUniqueOrThrow({ where: { variantId_warehouseId: { variantId, warehouseId: w.id } } }); };

describe("auth", () => {
  it("rejects a wrong password and a missing token", async () => {
    expect((await request(app).post("/api/auth/login").send({ email: "owner@test.local", password: "nope" })).status).toBe(401);
    expect((await request(app).get("/api/admin/orders")).status).toBe(401);
  });
  it("returns the signed-in user", async () => {
    const r = await request(app).get("/api/auth/me").set(auth());
    expect(r.status).toBe(200); expect(r.body.permissions).toContain("*");
  });
});

describe("permissions", () => {
  it("blocks a role without order access", async () => {
    const role = await api.post("/staff/roles", { name: `No orders ${uniq()}`, permissions: ["dashboard:view", "products:view"] });
    expect(role.status).toBe(201);
    const email = `limited-${uniq()}@test.local`;
    expect((await api.post("/staff/users", { name: "Limited Person", email, roleId: role.body.id, password: "Limited-pass-123" })).status).toBe(201);
    const login = await request(app).post("/api/auth/login").send({ email, password: "Limited-pass-123" });
    const h = { authorization: `Bearer ${login.body.accessToken}` };
    expect((await request(app).get("/api/admin/orders").set(h)).status).toBe(403);
    expect((await request(app).get("/api/admin/products").set(h)).status).toBe(200);
    expect((await request(app).post("/api/admin/products").set(h).send({})).status).toBe(403); // view ≠ manage
  });
});

describe("products", () => {
  it("creates, reads and updates a product with variants", async () => {
    const { productId, sku } = await makeProduct(7);
    const g = await api.get(`/products/${productId}`);
    expect(g.body.stock).toBe(7); expect(g.body.variants[0].sku).toBe(sku);
    const u = await api.put(`/products/${productId}`, { name: `Renamed ${sku}`, price: 900, mrp: 1200, status: "draft", variants: [{ id: g.body.variants[0].id, sku, title: "Default" }, { sku: `${sku}-B`, title: "Blue", stock: 3 }] });
    expect(u.status).toBe(200);
    expect((await api.get(`/products/${productId}`)).body.variants).toHaveLength(2);
  });
  it("validates price, MRP and duplicate SKUs", async () => {
    expect((await api.post("/products", { name: "Bad product", price: 500, mrp: 400, variants: [{ sku: `S-${uniq()}`, title: "x" }] })).status).toBe(422);
    const { sku } = await makeProduct();
    expect((await api.post("/products", { name: "Dupe sku", price: 500, mrp: 600, variants: [{ sku, title: "x" }] })).status).toBe(400);
  });
});

describe("order lifecycle", () => {
  it("walks a COD order from placed to reconciled, moving stock correctly", async () => {
    const { variantId } = await makeProduct(10);
    const o = await makeOrder(variantId, { qty: 2 });
    const step = (status: string) => api.post(`/orders/${o.id}/status`, { status });
    expect((await step("payment_verified")).status).toBe(409); // COD skips payment verification
    expect((await step("confirmed")).status).toBe(200);
    expect((await step("shipped")).status).toBe(409); // illegal jump
    expect((await step("inventory_reserved")).status).toBe(200);
    expect(await stock(variantId)).toMatchObject({ onHand: 10, reserved: 2 });
    for (const s of ["picking", "packing", "ready_to_ship"]) expect((await step(s)).status).toBe(200);
    expect(await prisma.shipment.count({ where: { orderId: o.id } })).toBe(1);
    expect((await step("shipped")).status).toBe(200);
    expect(await stock(variantId)).toMatchObject({ onHand: 8, reserved: 0 });
    for (const s of ["in_transit", "out_for_delivery", "delivered"]) expect((await step(s)).status).toBe(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe("paid");
    expect((await step("payment_reconciled")).status).toBe(200);
    expect((await api.get(`/orders/${o.id}`)).body.events.map((e: { status: string }) => e.status)).toEqual(["confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit", "out_for_delivery", "delivered", "payment_reconciled"]);
  });
  it("releases reserved stock when an order is cancelled, and refunds prepaid orders", async () => {
    const { variantId } = await makeProduct(5);
    const o = await makeOrder(variantId, { method: "upi", qty: 3 });
    for (const s of ["payment_verified", "confirmed", "inventory_reserved"]) expect((await api.post(`/orders/${o.id}/status`, { status: s })).status).toBe(200);
    expect((await stock(variantId)).reserved).toBe(3);
    expect((await api.post(`/orders/${o.id}/status`, { status: "cancelled", reason: "Customer request" })).status).toBe(200);
    expect(await stock(variantId)).toMatchObject({ onHand: 5, reserved: 0 });
    const rf = await prisma.refund.findFirstOrThrow({ where: { orderId: o.id } });
    expect(rf).toMatchObject({ amount: 3000, status: "pending" });
  });
  it("refuses to reserve more than is in stock", async () => {
    const { variantId } = await makeProduct(1);
    const o = await makeOrder(variantId, { qty: 2 });
    await api.post(`/orders/${o.id}/status`, { status: "confirmed" });
    const r = await api.post(`/orders/${o.id}/status`, { status: "inventory_reserved" });
    expect(r.status).toBe(409); expect(r.body.error).toMatch(/Not enough stock/);
  });
});

describe("refunds", () => {
  it("allows partial refunds up to the amount paid", async () => {
    const { variantId } = await makeProduct(5);
    const o = await makeOrder(variantId, { method: "card", qty: 1, price: 2000 });
    expect((await api.post(`/orders/${o.id}/refunds`, { amount: 2500, reason: "Too much" })).status).toBe(400);
    expect((await api.post(`/orders/${o.id}/refunds`, { amount: 500, reason: "Late delivery", complete: true })).status).toBe(201);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe("partially_refunded");
    expect((await api.post(`/orders/${o.id}/refunds`, { amount: 1501, reason: "Over" })).status).toBe(400);
    expect((await api.post(`/orders/${o.id}/refunds`, { amount: 1500, reason: "Rest", complete: true })).status).toBe(201);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe("refunded");
  });
  it("won't refund an unpaid order", async () => {
    const { variantId } = await makeProduct(5);
    const o = await makeOrder(variantId);
    expect((await api.post(`/orders/${o.id}/refunds`, { amount: 100, reason: "Nope" })).status).toBe(400);
  });
});

describe("returns", () => {
  it("approves, restocks and refunds a return", async () => {
    const { variantId } = await makeProduct(4);
    const o = await makeOrder(variantId, { method: "upi", qty: 1, price: 1200 });
    for (const s of ["payment_verified", "confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit", "out_for_delivery", "delivered"]) await api.post(`/orders/${o.id}/status`, { status: s });
    expect((await stock(variantId)).onHand).toBe(3);
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: o.id } });
    const rq = await api.post("/returns", { orderId: o.id, type: "return", reason: "Damaged", items: [{ orderItemId: item.id, qty: 1 }] });
    expect(rq.status).toBe(201);
    const to = (s: string) => api.post(`/returns/${rq.body.id}/status`, { status: s });
    expect((await to("refunded")).status).toBe(409); // must be approved and inspected first
    for (const s of ["approved", "pickup_scheduled", "picked_up", "received", "qc_passed"]) expect((await to(s)).status).toBe(200);
    expect((await stock(variantId)).onHand).toBe(4);
    expect((await to("refunded")).status).toBe(200);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(order).toMatchObject({ status: "returned", paymentStatus: "refunded" });
  });
});

describe("storefront API", () => {
  const shop = { get: (p: string) => request(app).get(`/api/store${p}`), post: (p: string, b: object) => request(app).post(`/api/store${p}`).send(b) };
  const address = { name: "Asha Rao", phone: "9876543210", line: "12 MG Road", city: "Bengaluru", state: "Karnataka", pin: "560001" };

  it("shows published products with live stock, and hides drafts", async () => {
    const { productId } = await makeProduct(7, 1500);
    const r = await shop.get("/bootstrap");
    expect(r.status).toBe(200);
    const p = r.body.products.find((x: any) => x.id === productId);
    expect(p).toMatchObject({ price: 1500, stock: 7 });
    expect((await api.post("/products/bulk", { ids: [productId], action: "draft" })).status).toBe(200);
    expect((await shop.get("/bootstrap")).body.products.some((x: any) => x.id === productId)).toBe(false);
  });

  it("places an order at server prices, then only the buyer's email can see or cancel it", async () => {
    const { productId, variantId } = await makeProduct(5, 2000);
    const email = `buyer-${uniq()}@example.com`;
    const r = await shop.post("/orders", { items: [{ productId, variantId, qty: 2 }], payment: "upi", delivery: "std", customer: { name: "Asha Rao", email }, address });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ subtotal: 4000, shippingFee: 0, total: 4000, paymentStatus: "paid" });
    const number = r.body.number;
    expect((await api.get(`/orders?q=${number}`)).body.data[0]?.number).toBe(number); // shows up in Supervision
    expect((await shop.post(`/orders/${number}/lookup`, { email: "someone-else@example.com" })).status).toBe(404);
    expect((await shop.post(`/orders/${number}/lookup`, { email })).status).toBe(200);
    const c = await shop.post(`/orders/${number}/cancel`, { email, reason: "Ordered by mistake" });
    expect(c.status).toBe(200);
    expect(c.body.status).toBe("cancelled");
  });

  it("refuses to sell more than is in stock", async () => {
    const { productId, variantId } = await makeProduct(1, 500);
    const r = await shop.post("/orders", { items: [{ productId, variantId, qty: 3 }], payment: "cod", customer: { name: "Asha Rao", email: `b-${uniq()}@example.com` }, address });
    expect(r.status).toBe(409);
  });
});

describe("storefront rules from Supervision", () => {
  const shop = { get: (p: string) => request(app).get(`/api/store${p}`), post: (p: string, b: object) => request(app).post(`/api/store${p}`).send(b) };
  const address = { name: "Asha Rao", phone: "9876543210", line: "12 MG Road", city: "Guwahati", state: "Assam", pin: "781001" };

  it("applies a live flash sale and an automatic discount, and charges the zone's delivery fee", async () => {
    const { productId, variantId } = await makeProduct(10, 1000);
    const brand = await prisma.brand.create({ data: { name: `Rule brand ${uniq()}`, slug: `rule-brand-${uniq()}` } });
    await prisma.product.update({ where: { id: productId }, data: { brandId: brand.id } });
    const sale = await prisma.flashSale.create({ data: { name: "Test flash", discount: 20, productIds: JSON.stringify([productId]), startsAt: new Date(Date.now() - 6e4), endsAt: new Date(Date.now() + 36e5) } });
    const rule = await prisma.discountRule.create({ data: { name: "Test brand 10%", kind: "brand", target: brand.slug, type: "pct", value: 10 } });
    const zone = await prisma.shippingZone.create({ data: { name: `Zone ${uniq()}`, regions: JSON.stringify(["781"]), methods: { create: [{ name: "Hill courier", minDays: 3, maxDays: 6, rate: 120, codAllowed: false }] } }, include: { methods: true } });
    try {
      const boot = (await shop.get("/bootstrap")).body;
      expect(boot.products.find((p: any) => p.id === productId).price).toBe(800); // 20% flash sale
      expect(boot.zones.some((z: any) => z.id === zone.id)).toBe(true);
      const q = await shop.post("/quote", { items: [{ productId, variantId, qty: 2 }], payment: "upi", delivery: zone.methods[0].id, address });
      expect(q.status).toBe(200);
      expect(q.body).toMatchObject({ subtotal: 1600, discount: 160, shippingFee: 120, total: 1560 });
      const cod = await shop.post("/quote", { items: [{ productId, variantId, qty: 1 }], payment: "cod", delivery: zone.methods[0].id, address });
      expect(cod.status).toBe(400); // COD not allowed with this method
      const wrongZone = await shop.post("/quote", { items: [{ productId, variantId, qty: 1 }], payment: "upi", delivery: zone.methods[0].id, address: { state: "Kerala", pin: "682001" } });
      expect(wrongZone.status).toBe(400);
    } finally {
      await prisma.flashSale.delete({ where: { id: sale.id } }); await prisma.discountRule.delete({ where: { id: rule.id } }); await prisma.shippingZone.delete({ where: { id: zone.id } });
    }
  });

  it("serves homepage sections, menus and published pages", async () => {
    const b = (await shop.get("/bootstrap")).body.content;
    expect(b.sections.length).toBeGreaterThan(20);
    expect(b.nav.footer.some((c: any) => c.children.length > 0)).toBe(true);
    expect(b.pages.find((p: any) => p.slug === "privacy").content).toContain("## ");
    expect(b.pages.some((p: any) => p.slug === "diwali-gift-guide")).toBe(false); // drafts stay hidden
  });
});

describe("shop customer accounts", () => {
  const mail = () => `shopper-${uniq()}@example.com`;
  const signUp = async (agent: ReturnType<typeof request.agent>, email: string, password = "garden-path-42") => {
    const s = await agent.post("/api/store/account/signup").send({ name: "Neha Kapoor", email, password });
    expect(s.status).toBe(200); expect(s.body.devCode).toMatch(/^\d{6}$/);
    const v = await agent.post("/api/store/account/verify").send({ email, purpose: "signup", code: s.body.devCode });
    expect(v.status).toBe(200);
    return v.body.user;
  };

  it("signs up with an email code, signs in and out, and rejects wrong passwords and codes", async () => {
    const a = request.agent(app), email = mail();
    const s = await a.post("/api/store/account/signup").send({ name: "Neha Kapoor", email, password: "garden-path-42" });
    const wrong = await a.post("/api/store/account/verify").send({ email, purpose: "signup", code: s.body.devCode === "111111" ? "222222" : "111111" });
    expect(wrong.status).toBe(400);
    const v = await a.post("/api/store/account/verify").send({ email, purpose: "signup", code: s.body.devCode });
    expect(v.body.user).toMatchObject({ email, name: "Neha Kapoor", emailVerified: true });
    expect((await a.get("/api/store/account/me")).body.user.email).toBe(email);
    expect((await a.post("/api/store/account/signup").send({ name: "Again", email, password: "garden-path-42" })).status).toBe(409);
    await a.post("/api/store/account/logout");
    expect((await a.get("/api/store/account/me")).body.user).toBeNull();
    expect((await a.post("/api/store/account/login").send({ email, password: "wrong-pass-1" })).status).toBe(401);
    expect((await a.post("/api/store/account/login").send({ email, password: "garden-path-42" })).status).toBe(200);
    const c = await prisma.customer.findUniqueOrThrow({ where: { email } });
    expect(c.passwordHash).not.toContain("garden"); // stored scrambled
  });

  it("resets a password and signs out the old session", async () => {
    const old = request.agent(app), email = mail();
    await signUp(old, email);
    const fresh = request.agent(app);
    const f = await fresh.post("/api/store/account/forgot").send({ email });
    const v = await fresh.post("/api/store/account/verify").send({ email, purpose: "reset", code: f.body.devCode });
    expect(v.body.resetToken).toBeTruthy();
    expect((await fresh.post("/api/store/account/reset").send({ token: v.body.resetToken, password: "new-secret-77" })).status).toBe(200);
    expect((await old.get("/api/store/account/me")).body.user).toBeNull(); // old device signed out
    expect((await fresh.post("/api/store/account/reset").send({ token: v.body.resetToken, password: "again-secret-88" })).status).toBe(400); // token used up
    expect((await request(app).post("/api/store/account/forgot").send({ email: mail() })).body).toEqual({ sent: true }); // unknown email: same answer, no code
  });

  it("keeps addresses, wishlist and points, and only for the signed-in customer", async () => {
    const a = request.agent(app), email = mail();
    expect((await request(app).get("/api/store/account/addresses")).status).toBe(401);
    await signUp(a, email);
    const home = { label: "Home", name: "Neha Kapoor", phone: "9876543210", line: "4 Park Street", city: "Kolkata", state: "West Bengal", pin: "700016" };
    let list = (await a.post("/api/store/account/addresses").send(home)).body;
    expect(list[0].isDefault).toBe(true);
    list = (await a.post("/api/store/account/addresses").send({ ...home, label: "Work", isDefault: true })).body;
    expect(list.find((x: any) => x.label === "Work").isDefault).toBe(true);
    const other = request.agent(app); await signUp(other, mail());
    expect((await other.delete(`/api/store/account/addresses/${list[0].id}`)).status).toBe(404); // not theirs
    expect((await a.put("/api/store/account/wishlist").send({ ids: [3, 1, 3] })).body).toEqual([3, 1]);
    expect((await a.get("/api/store/account/wishlist")).body).toEqual([3, 1]);
    const p = (await a.get("/api/store/account/points")).body;
    expect(p).toMatchObject({ balance: 0, enabled: true });
  });

  it("places an order on the account, spends points and returns them if cancelled", async () => {
    const a = request.agent(app), email = mail();
    const user = await signUp(a, email);
    await prisma.loyaltyEntry.create({ data: { customerId: user.id, points: 300, reason: "Test bonus" } });
    const { productId, variantId } = await makeProduct(5, 1000);
    const address = { name: "Neha Kapoor", phone: "9876543210", line: "4 Park Street", city: "Kolkata", state: "West Bengal", pin: "700016" };
    const o = await a.post("/api/store/orders").send({ items: [{ productId, variantId, qty: 1 }], payment: "cod", delivery: "std", customer: { name: "Neha", email: "someone-else@example.com" }, address, points: 1000 });
    expect(o.status).toBe(201);
    const order = await prisma.order.findUniqueOrThrow({ where: { number: o.body.number }, include: { customer: true } });
    expect(order.customer?.email).toBe(email); // goes to the signed-in account, not the typed email
    expect(order.pointsUsed).toBe(300);
    expect((await a.get("/api/store/account/points")).body.balance).toBe(0);
    const mine = (await a.get("/api/store/account/orders")).body;
    expect(mine[0]).toMatchObject({ number: o.body.number, pointsUsed: 300 });
    expect(mine[0].items[0]).toMatchObject({ productId, qty: 1 });
    await a.post(`/api/store/orders/${o.body.number}/cancel`).send({ email, reason: "Changed my mind" });
    expect((await a.get("/api/store/account/points")).body.balance).toBe(300);
  });
});
