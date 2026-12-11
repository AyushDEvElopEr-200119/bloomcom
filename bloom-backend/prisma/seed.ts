/* DEMO SEED: fills the database with realistic, clearly fictional data so every admin screen has
   something to show. Customers use example.com emails. Run with `npm run setup` (reset + seed). */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
// @ts-expect-error plain JS data module copied from the storefront
import { categories as CATS, brands as BRANDS, products as PRODUCTS, coupons as COUPONS, faqs as FAQS } from "./catalog-data.js";
import { ORDER_FLOW, PERMISSIONS } from "../src/lib/constants.js";
import { DEFAULT_SETTINGS } from "../src/lib/settings.js";
import { importShopContent } from "./import-shop-content.js";

const prisma = new PrismaClient();
const js = (v: unknown) => JSON.stringify(v);
const DAY = 864e5;
const NOW = Date.now();

/* deterministic random numbers so every reseed looks the same */
let seed = 20261210;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const chance = (p: number) => rnd() < p;
const ago = (days: number, hours = 0) => new Date(NOW - days * DAY - hours * 36e5);

const FIRST = ["Aarav", "Diya", "Kabir", "Ananya", "Vihaan", "Ishita", "Arjun", "Meera", "Rohan", "Saanvi", "Aditya", "Kavya", "Reyansh", "Anika", "Vivaan", "Tara", "Krish", "Myra", "Siddharth", "Naina", "Dev", "Riya", "Yash", "Pooja", "Nikhil", "Sneha", "Rahul", "Aisha", "Karan", "Zoya"];
const LAST = ["Sharma", "Iyer", "Reddy", "Nair", "Gupta", "Menon", "Kapoor", "Das", "Joshi", "Rao", "Banerjee", "Pillai", "Mehta", "Khan", "Singh", "Patel", "Bose", "Kulkarni"];
const CITIES: [string, string, string][] = [["Bengaluru", "Karnataka", "5600"], ["Mumbai", "Maharashtra", "4000"], ["Delhi", "Delhi", "1100"], ["Chennai", "Tamil Nadu", "6000"], ["Hyderabad", "Telangana", "5000"], ["Pune", "Maharashtra", "4110"], ["Kolkata", "West Bengal", "7000"], ["Jaipur", "Rajasthan", "3020"], ["Kochi", "Kerala", "6820"], ["Ahmedabad", "Gujarat", "3800"]];
const STREETS = ["MG Road", "Linking Road", "Park Street", "Anna Salai", "Banjara Hills Rd 2", "FC Road", "Civil Lines", "Marine Drive", "100 Feet Road", "Sector 18"];

async function main() {
  const ownerEmail = (process.env.SEED_OWNER_EMAIL || "owner@bloom.local").toLowerCase();
  const ownerPassword = process.env.SEED_OWNER_PASSWORD;
  if (!ownerPassword) throw new Error("Set SEED_OWNER_PASSWORD in .env before seeding");
  if (await prisma.staffUser.count()) { console.log("Database already has data. To wipe it and reseed run: npm run reset-demo"); return; }

  /* ---------- settings ---------- */
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) await prisma.setting.create({ data: { key, value: js(value) } });

  /* ---------- roles & staff ---------- */
  const mods = (list: string[], level: "view" | "manage") => list.map(m => `${m}:${level}`);
  const roles = {
    owner: await prisma.role.create({ data: { name: "Owner", description: "Full access to everything, including staff and billing", permissions: js(["*"]), system: true } }),
    manager: await prisma.role.create({ data: { name: "Store manager", description: "Runs the store day to day. No staff or integration changes.", permissions: js(PERMISSIONS.filter(p => !["staff:manage", "integrations:manage", "settings:manage"].includes(p))) } }),
    fulfil: await prisma.role.create({ data: { name: "Fulfilment", description: "Picks, packs and ships orders; handles returns and stock", permissions: js([...mods(["orders", "inventory", "shipping", "returns"], "manage"), ...mods(["dashboard", "products", "customers"], "view")]) } }),
    support: await prisma.role.create({ data: { name: "Customer support", description: "Answers tickets and looks up orders and customers", permissions: js([...mods(["support", "customers"], "manage"), ...mods(["dashboard", "orders", "returns", "products"], "view")]) } }),
    marketing: await prisma.role.create({ data: { name: "Marketing", description: "Campaigns, coupons and storefront content", permissions: js([...mods(["marketing", "storefront"], "manage"), ...mods(["dashboard", "products", "catalog", "customers", "reports"], "view")]) } }),
    finance: await prisma.role.create({ data: { name: "Finance", description: "Payments, refunds, settlements and reports", permissions: js([...mods(["payments", "reports"], "manage"), ...mods(["dashboard", "orders", "returns", "vendors", "suppliers"], "view")]) } }),
  };
  const owner = await prisma.staffUser.create({ data: { name: "Riya Kapoor", email: ownerEmail, passwordHash: await bcrypt.hash(ownerPassword, 10), roleId: roles.owner.id, lastLoginAt: ago(0, 2) } });
  // Other demo staff get random, unknown passwords: sign in as the owner and reset them from Staff if needed.
  const lockedHash = await bcrypt.hash(crypto.randomUUID(), 10);
  const staff = [owner];
  for (const [name, email, role, active] of [["Arjun Menon", "arjun@bloom.local", roles.manager, true], ["Sneha Rao", "sneha@bloom.local", roles.fulfil, true], ["Imran Khan", "imran@bloom.local", roles.fulfil, true], ["Tara Iyer", "tara@bloom.local", roles.support, true], ["Dev Joshi", "dev@bloom.local", roles.marketing, true], ["Naina Bose", "naina@bloom.local", roles.finance, false]] as const)
    staff.push(await prisma.staffUser.create({ data: { name, email, passwordHash: lockedHash, roleId: role.id, active, lastLoginAt: active ? ago(int(0, 6), int(1, 20)) : null } }));
  for (let i = 0; i < 25; i++) {
    const s = pick(staff);
    await prisma.loginHistory.create({ data: { staffId: s.id, email: s.email, success: chance(0.9), ip: `10.0.${int(1, 9)}.${int(2, 250)}`, userAgent: pick(["Chrome on Windows", "Safari on macOS", "Chrome on Android"]), createdAt: ago(int(0, 20), int(0, 23)) } });
  }

  /* ---------- warehouses ---------- */
  const whMain = await prisma.warehouse.create({ data: { name: "Bengaluru fulfilment centre", code: "BLR1", address: "Plot 22, KIADB Industrial Area, Hoskote", city: "Bengaluru", pin: "562114", manager: "Sneha Rao", phone: "+91 80 4000 2100", isDefault: true } });
  const whNorth = await prisma.warehouse.create({ data: { name: "Delhi NCR hub", code: "DEL1", address: "Khasra 41, Bilaspur Road, Gurugram", city: "Gurugram", pin: "122413", manager: "Imran Khan", phone: "+91 124 400 2200" } });
  await prisma.warehouse.create({ data: { name: "Mumbai returns centre", code: "BOM-R", address: "Unit 7, Bhiwandi Logistics Park", city: "Bhiwandi", pin: "421302", manager: "Imran Khan", active: false } });

  /* ---------- catalogue ---------- */
  const catIds: Record<string, number> = {};
  for (const [i, c] of CATS.entries()) {
    const parent = await prisma.category.create({ data: { name: c.name, slug: c.slug, image: c.img, position: i, attrs: js(c.name === "Fashion" ? ["Material", "Fit"] : c.name === "Electronics" ? ["Battery", "Connectivity"] : []), seoTitle: `${c.name} | Bloom`, seoDesc: `Shop ${c.name.toLowerCase()} at Bloom.` } });
    catIds[c.slug] = parent.id;
    for (const [j, s] of c.subs.entries()) catIds[`${c.slug}/${s.slug}`] = (await prisma.category.create({ data: { name: s.name, slug: `${c.slug}-${s.slug}`, parentId: parent.id, position: j } })).id;
  }
  const brandIds: Record<string, number> = {};
  for (const b of BRANDS) brandIds[b.slug] = (await prisma.brand.create({ data: { name: b.name, slug: b.slug, about: `${b.about} Founded ${b.since}.` } })).id;

  const vendor = await prisma.vendor.create({ data: { name: "Kora Living Studios", email: "partners@koraliving.example.com", phone: "+91 141 400 3300", gstin: "08AAACK1234M1Z2", status: "approved", commission: 12, payoutInfo: "HDFC ****4321" } });
  await prisma.vendor.create({ data: { name: "Lumière Naturals", email: "sell@lumiere.example.com", status: "approved", commission: 15 } });
  await prisma.vendor.create({ data: { name: "Coastline Crafts", email: "hello@coastline.example.com", status: "pending", commission: 12 } });
  await prisma.vendor.create({ data: { name: "QuickGadget Traders", email: "ops@quickgadget.example.com", status: "suspended", commission: 8 } });

  type V = { id: number; sku: string; title: string; price: number; productId: number; name: string; image: string };
  const variants: V[] = [];
  for (const p of PRODUCTS) {
    const product = await prisma.product.create({
      data: {
        name: p.name, slug: p.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        description: p.desc, status: p.id === 36 ? "draft" : "published", categoryId: catIds[`${p.catSlug}/${p.subSlug}`], brandId: brandIds[p.brandSlug],
        vendorId: p.brand === "Kora Living" ? vendor.id : null, price: p.price, mrp: p.mrp, costPrice: Math.round(p.price * 0.55), taxRate: p.cat === "Beauty" ? 12 : 18,
        hsn: p.cat === "Electronics" ? "8518" : "6403", badge: p.badge, featured: !!p.trending, specs: js(p.specs), tags: js([p.cat, p.sub, p.badge].filter(Boolean)),
        seoTitle: `${p.name} | Bloom`, seoDesc: p.desc.slice(0, 150), createdAt: new Date(p.createdAt),
        images: { create: p.gallery.map((url: string, i: number) => ({ url, alt: `${p.name} view ${i + 1}`, position: i })) },
      },
    });
    const colours: { name: string }[] = p.colors; const sizes: string[] = p.sizes ?? [null];
    const combos = colours.flatMap(c => sizes.map(s => ({ c: c.name, s })));
    const per = p.stock === 0 ? 0 : Math.max(1, Math.round(p.stock / Math.sqrt(combos.length)));
    for (const [k, { c, s }] of combos.entries()) {
      const sku = `${p.sku}-${c.slice(0, 3).toUpperCase()}${s ? "-" + s.replace(/\s+/g, "") : ""}`;
      const v = await prisma.productVariant.create({ data: { productId: product.id, sku, title: [c, s].filter(Boolean).join(" / "), options: js(s ? { Colour: c, Size: s } : { Colour: c }), barcode: `890${String(p.id).padStart(4, "0")}${String(k).padStart(5, "0")}`, lowStockAt: 5 } });
      const qty = per === 0 ? 0 : Math.max(0, per + int(-2, 3));
      const north = Math.floor(qty * 0.3);
      await prisma.inventoryItem.create({ data: { variantId: v.id, warehouseId: whMain.id, onHand: qty - north, bin: `A${int(1, 12)}-${int(1, 40)}` } });
      await prisma.inventoryItem.create({ data: { variantId: v.id, warehouseId: whNorth.id, onHand: north, bin: `N${int(1, 6)}-${int(1, 30)}` } });
      variants.push({ id: v.id, sku, title: v.title, price: p.price, productId: product.id, name: p.name, image: p.img });
    }
  }

  /* ---------- customers ---------- */
  const groups = {
    vip: await prisma.customerGroup.create({ data: { name: "VIP", discount: 10, rules: js({ minSpend: 50000 }) } }),
    regular: await prisma.customerGroup.create({ data: { name: "Regular", rules: js({ minOrders: 2 }) } }),
    fresh: await prisma.customerGroup.create({ data: { name: "New", rules: js({ maxOrders: 1 }) } }),
    wholesale: await prisma.customerGroup.create({ data: { name: "Wholesale", discount: 15 } }),
  };
  const customers = [];
  for (let i = 0; i < 60; i++) {
    const f = FIRST[i % FIRST.length], l = pick(LAST); const [city, state, pin] = pick(CITIES);
    const phone = `9${int(100000000, 999999999)}`;
    const c = await prisma.customer.create({
      data: {
        name: `${f} ${l}`, email: `${f}.${l}${i}`.toLowerCase() + "@example.com", phone, groupId: i < 6 ? groups.vip.id : i < 40 ? groups.regular.id : i === 58 ? groups.wholesale.id : groups.fresh.id,
        blocked: i === 57, blockNote: i === 57 ? "Repeated COD refusals (demo)" : null, marketing: chance(0.75), createdAt: ago(i % 3 === 0 ? int(0, 45) : int(46, 420)), lastSeen: ago(int(0, 40)),
        addresses: { create: [{ label: "Home", name: `${f} ${l}`, phone, line: `${int(1, 220)}, ${pick(STREETS)}`, city, state, pin: pin + String(int(10, 99)), isDefault: true }, ...(chance(0.3) ? [{ label: "Work", name: `${f} ${l}`, phone, line: `Floor ${int(1, 9)}, ${pick(["Tech Park", "Trade Centre", "Business Bay"])}`, city, state, pin: pin + String(int(10, 99)) }] : [])] },
      },
      include: { addresses: true },
    });
    customers.push(c);
  }

  /* ---------- shipping ---------- */
  const zMetro = await prisma.shippingZone.create({ data: { name: "Metro cities", regions: js(["Karnataka", "Maharashtra", "Delhi", "Tamil Nadu", "Telangana", "West Bengal"]) } });
  const zRest = await prisma.shippingZone.create({ data: { name: "Rest of India", regions: js(["*"]) } });
  const zNE = await prisma.shippingZone.create({ data: { name: "North East & islands", regions: js(["Assam", "Meghalaya", "Manipur", "Andaman and Nicobar Islands"]), active: true } });
  for (const z of [zMetro, zRest, zNE]) {
    const slow = z.id === zNE.id ? 3 : z.id === zRest.id ? 2 : 0;
    await prisma.shippingMethod.create({ data: { zoneId: z.id, name: "Standard", minDays: 1 + slow, maxDays: 3 + slow, rate: 49, freeAbove: 499 } });
    await prisma.shippingMethod.create({ data: { zoneId: z.id, name: "Express", minDays: 1, maxDays: 1 + slow, rate: 149, codAllowed: z.id !== zNE.id } });
  }
  await prisma.shippingMethod.create({ data: { zoneId: zMetro.id, name: "Same day (Bengaluru)", minDays: 0, maxDays: 0, rate: 249, codAllowed: false } });
  const couriers = [
    await prisma.courier.create({ data: { name: "Delhivery", code: "DLV", tracking: "https://www.delhivery.com/track/package/{awb}", priority: 1 } }),
    await prisma.courier.create({ data: { name: "Blue Dart", code: "BDT", tracking: "https://www.bluedart.com/tracking?awb={awb}", priority: 2 } }),
    await prisma.courier.create({ data: { name: "Ekart", code: "EKT", tracking: "https://ekartlogistics.com/track/{awb}", priority: 3 } }),
    await prisma.courier.create({ data: { name: "Bloom Express (own fleet)", code: "BLX", tracking: "https://bloom.shop/track/{awb}", priority: 0 } }),
  ];
  await prisma.courier.create({ data: { name: "India Post", code: "IPS", tracking: "https://www.indiapost.gov.in/track?{awb}", active: false, priority: 9 } });

  /* ---------- coupons & marketing ---------- */
  for (const c of COUPONS) await prisma.coupon.create({ data: { code: c.code, title: c.title, type: c.type, value: c.value, minOrder: c.min, maxDiscount: c.max ?? null, usageLimit: c.code === "WEEKEND10" ? 500 : null, used: int(20, 300), perCustomer: c.code === "BLOOM20" ? 1 : 3, endsAt: new Date(c.expires), startsAt: ago(60) } });
  await prisma.coupon.create({ data: { code: "DIWALI25", title: "Diwali 25% off", type: "pct", value: 25, minOrder: 1999, maxDiscount: 2500, used: 812, active: false, startsAt: ago(55), endsAt: ago(40) } });

  /* ---------- orders ---------- */
  const reserveStates = new Set(["inventory_reserved", "picking", "packing", "ready_to_ship"]);
  const LABEL: Record<string, string> = { placed: "Order placed by customer", payment_verified: "Payment captured", confirmed: "Order confirmed", inventory_reserved: "Stock reserved at BLR1", picking: "Picking started", packing: "Packed and weighed", ready_to_ship: "Label generated", shipped: "Handed to courier", in_transit: "In transit", out_for_delivery: "Out for delivery", delivered: "Delivered to customer", payment_reconciled: "Payment settled and reconciled" };
  let orderNo = 0, invNo = 0, refNo = 0, retNo = 0, cnNo = 0, awbNo = 0, txNo = 0;
  const reservations = new Map<number, number>();
  const year = new Date().getFullYear();

  for (let i = 0; i < 150; i++) {
    const days = Math.floor(Math.pow(rnd(), 1.3) * 90); // more recent orders
    const placedAt = ago(days, int(0, 20));
    const cust = customers[i < 20 ? i % 6 : int(0, 56)]; // VIPs order more often
    const addr = cust.addresses[0];
    const method = pick(["upi", "upi", "card", "card", "cod", "net", "wallet"] as const);
    const lines = Array.from({ length: chance(0.35) ? int(2, 3) : 1 }, () => pick(variants));
    const items = [...new Map(lines.map(v => [v.id, v])).values()].map(v => ({ v, qty: chance(0.15) ? 2 : 1 }));
    const subtotal = items.reduce((s, x) => s + x.v.price * x.qty, 0);
    const coupon = chance(0.25) ? pick(COUPONS.filter((c: { min: number }) => c.min <= subtotal)) as { code: string; type: string; value: number; max?: number } | undefined : undefined;
    const discount = !coupon ? 0 : coupon.type === "pct" ? Math.min(Math.round(subtotal * coupon.value / 100), coupon.max ?? 1e9) : coupon.type === "flat" ? coupon.value : 0;
    const shippingFee = coupon?.type === "ship" || subtotal >= 499 ? 0 : 49;
    const codFee = method === "cod" ? 49 : 0;
    const pointsUsed = chance(0.1) ? int(50, 300) : 0;
    const total = subtotal - discount + shippingFee + codFee - pointsUsed;
    const tax = Math.round((subtotal - discount) - (subtotal - discount) / 1.18);

    // choose the outcome by age
    let status: string;
    const r = rnd();
    if (method !== "cod" && r < 0.04) status = "failed";
    else if (r < 0.1) status = "cancelled";
    else if (days > 18) status = r < 0.17 ? "returned" : r < 0.5 ? "delivered" : "payment_reconciled";
    else if (days > 6) status = pick(["delivered", "delivered", "out_for_delivery", "in_transit", "shipped", "payment_reconciled"]);
    else if (days > 1) status = pick(["confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit"]);
    else status = pick(["placed", "placed", "payment_verified", "confirmed", "inventory_reserved"]);
    if (method === "cod" && status === "payment_verified") status = "confirmed";

    const reachedIdx = status === "returned" ? ORDER_FLOW.indexOf("delivered") : status === "cancelled" ? int(0, 3) : status === "failed" ? 0 : ORDER_FLOW.indexOf(status as (typeof ORDER_FLOW)[number]);
    const delivered = reachedIdx >= ORDER_FLOW.indexOf("delivered");
    const paymentStatus = status === "failed" ? "failed" : status === "cancelled" ? (method === "cod" ? "pending" : reachedIdx >= 1 ? "refunded" : "pending")
      : status === "returned" ? "refunded" : status === "payment_reconciled" ? "reconciled" : method === "cod" ? (delivered ? "paid" : "pending") : reachedIdx >= 1 || status !== "placed" ? "paid" : "pending";

    const number = `BL${10000 + ++orderNo}`;
    const order = await prisma.order.create({
      data: {
        number, customerId: cust.id, status, paymentMethod: method, paymentStatus, subtotal, discount, shippingFee, codFee, tax, total, couponCode: coupon?.code, pointsUsed,
        address: js({ name: addr.name, phone: addr.phone, line: addr.line, city: addr.city, state: addr.state, pin: addr.pin }),
        deliveryOption: chance(0.2) ? "Express" : "Standard", warehouseId: reachedIdx >= 3 ? whMain.id : null,
        cancelReason: status === "cancelled" ? pick(["Ordered by mistake", "Found a better price", "Delivery date too late", "Changed my mind"]) : null,
        placedAt, updatedAt: placedAt,
        items: { create: items.map(({ v, qty }) => ({ variantId: v.id, sku: v.sku, name: v.name, options: v.title, image: v.image, price: v.price, qty, picked: reachedIdx >= 5 ? qty : 0, packed: reachedIdx >= 6 ? qty : 0, returned: status === "returned" ? qty : 0 })) },
      },
      include: { items: true },
    });

    // timeline
    const step = (k: number) => new Date(placedAt.getTime() + k * (k > 6 ? 16 : 3) * 36e5);
    const flowEnd = status === "failed" ? -1 : reachedIdx;
    await prisma.orderEvent.create({ data: { orderId: order.id, status: "placed", note: LABEL.placed, actor: "customer", createdAt: placedAt } });
    for (let k = 1; k <= flowEnd; k++) {
      const s = ORDER_FLOW[k];
      if (method === "cod" && s === "payment_verified") continue;
      await prisma.orderEvent.create({ data: { orderId: order.id, status: s, note: LABEL[s], actor: k <= 2 ? "system" : pick(staff.slice(1, 4)).name, createdAt: step(k) } });
    }
    if (status === "failed") await prisma.orderEvent.create({ data: { orderId: order.id, status: "failed", note: "Payment declined by bank", createdAt: new Date(placedAt.getTime() + 60000) } });
    if (status === "cancelled") await prisma.orderEvent.create({ data: { orderId: order.id, status: "cancelled", note: `Cancelled by customer: ${order.cancelReason}`, actor: "customer", createdAt: step(reachedIdx + 1) } });

    // payments
    if (method !== "cod") await prisma.transaction.create({ data: { orderId: order.id, ref: `pay_${(++txNo).toString(36).padStart(6, "0")}DEMO`, gateway: method === "card" ? "stripe" : "razorpay", method, amount: total, status: status === "failed" ? "failed" : status === "placed" && paymentStatus === "pending" ? "pending" : "success", message: status === "failed" ? "Card declined (demo)" : null, createdAt: placedAt } });
    else if (delivered) await prisma.transaction.create({ data: { orderId: order.id, ref: `cod_${(++txNo).toString(36).padStart(6, "0")}DEMO`, gateway: "cod", method, amount: total, status: "success", message: "Cash collected by courier", createdAt: step(10) } });

    if (reachedIdx >= 2 && status !== "failed") await prisma.invoice.create({ data: { number: `INV-${year}-${String(++invNo).padStart(5, "0")}`, orderId: order.id, amount: total, tax, createdAt: step(2) } });

    // stock reservations for orders waiting in the warehouse
    if (reserveStates.has(status)) for (const it of order.items) reservations.set(it.variantId!, (reservations.get(it.variantId!) ?? 0) + it.qty);

    // shipments
    if (reachedIdx >= ORDER_FLOW.indexOf("ready_to_ship") && !["cancelled", "failed"].includes(status)) {
      const c = pick(couriers);
      const shipStatus = status === "ready_to_ship" ? "created" : status === "shipped" ? "picked_up" : status === "in_transit" ? "in_transit" : status === "out_for_delivery" ? "out_for_delivery" : "delivered";
      const ev = [["created", "Label created", "BLR1"], ["picked_up", "Picked up", addr.city === "Bengaluru" ? "Bengaluru" : "Hoskote hub"], ["in_transit", "In transit", "Regional hub"], ["out_for_delivery", "Out for delivery", addr.city], ["delivered", "Delivered", addr.city]];
      const upto = ev.findIndex(e => e[0] === shipStatus);
      await prisma.shipment.create({ data: { orderId: order.id, courierId: c.id, awb: `${c.code}${String(7700000 + ++awbNo)}`, status: shipStatus, weightGrams: 400 * items.length + 200, pickupAt: step(7), events: js(ev.slice(0, upto + 1).map((e, k) => ({ at: step(7 + k), status: e[0], note: e[1], location: e[2] }))), createdAt: step(6) } });
    }

    // refunds for cancelled prepaid orders
    if (status === "cancelled" && paymentStatus === "refunded") {
      const rf = await prisma.refund.create({ data: { number: `RF${1000 + ++refNo}`, orderId: order.id, amount: total, reason: "Order cancelled", method: "original", status: "completed", createdAt: step(reachedIdx + 1) } });
      await prisma.creditNote.create({ data: { number: `CN-${year}-${String(++cnNo).padStart(4, "0")}`, refundId: rf.id, amount: total } });
      await prisma.transaction.create({ data: { orderId: order.id, ref: `rfnd_${(++txNo).toString(36).padStart(6, "0")}DEMO`, gateway: method === "card" ? "stripe" : "razorpay", method, type: "refund", amount: total, status: "success", createdAt: step(reachedIdx + 2) } });
    }

    // returns: completed ones for "returned" orders, open ones for some delivered orders
    const openReturn = status === "delivered" && days < 25 && chance(0.35);
    if (status === "returned" || openReturn) {
      const it = order.items[0];
      const retStatus = status === "returned" ? "closed" : pick(["requested", "requested", "approved", "pickup_scheduled", "picked_up", "received"]);
      const type = status === "returned" ? "return" : chance(0.3) ? "exchange" : "return";
      const amount = it.price * it.qty;
      const ret = await prisma.returnRequest.create({ data: { number: `RT${1000 + ++retNo}`, orderId: order.id, type, status: retStatus, reason: pick(["Size doesn't fit", "Damaged or defective", "Not as described", "Received the wrong item", "No longer needed"]), note: chance(0.5) ? "Box was dented on arrival." : null, items: js([{ orderItemId: it.id, qty: it.qty, ...(type === "exchange" ? { swap: "Next size up" } : {}) }]), amount, restocked: retStatus === "closed", createdAt: step(12) } });
      if (status === "returned") {
        await prisma.orderEvent.create({ data: { orderId: order.id, status: "returned", note: `Return ${ret.number} completed and refunded`, actor: "Sneha Rao", createdAt: step(16) } });
        const rf = await prisma.refund.create({ data: { number: `RF${1000 + ++refNo}`, orderId: order.id, returnId: ret.id, amount, reason: ret.reason, method: "original", status: "completed", partial: amount < total, createdAt: step(16) } });
        await prisma.creditNote.create({ data: { number: `CN-${year}-${String(++cnNo).padStart(4, "0")}`, refundId: rf.id, amount } });
      }
    }

    // loyalty points
    if (delivered && status !== "returned") await prisma.loyaltyEntry.create({ data: { customerId: cust.id, points: Math.floor(total / 100) * 5, reason: "Order delivered", ref: number, createdAt: step(10) } });
    if (pointsUsed) await prisma.loyaltyEntry.create({ data: { customerId: cust.id, points: -pointsUsed, reason: "Redeemed at checkout", ref: number, createdAt: placedAt } });
  }
  // apply reservations (make sure there is enough on hand to cover them)
  for (const [variantId, qty] of reservations) {
    const inv = await prisma.inventoryItem.findUniqueOrThrow({ where: { variantId_warehouseId: { variantId, warehouseId: whMain.id } } });
    await prisma.inventoryItem.update({ where: { id: inv.id }, data: { reserved: qty, onHand: Math.max(inv.onHand, qty) } });
    await prisma.stockMovement.create({ data: { variantId, warehouseId: whMain.id, qty: -qty, type: "reserve", reason: "Open orders", ref: "seed" } });
  }

  // a few one-off stock movements for history
  for (let i = 0; i < 30; i++) {
    const v = pick(variants);
    const type = pick(["adjustment", "receipt", "transfer-out", "transfer-in", "sale", "return"]);
    const qty = type === "sale" || type === "transfer-out" ? -int(1, 4) : int(1, 20);
    await prisma.stockMovement.create({ data: { variantId: v.id, warehouseId: type === "transfer-in" ? whNorth.id : whMain.id, qty, type, reason: type === "adjustment" ? pick(["Cycle count correction", "Damaged in storage", "Found during audit"]) : null, ref: type === "receipt" ? `PO-${1000 + int(1, 4)}` : null, staffId: pick(staff).id, createdAt: ago(int(0, 60), int(0, 23)) } });
  }

  /* ---------- suppliers & purchase orders ---------- */
  const suppliers = [];
  for (const [name, contact, terms] of [["Sonic Components Pvt Ltd", "Vikram Shah", "Net 30"], ["Jaipur Handicraft Collective", "Rekha Meena", "Net 15"], ["Tiruppur Knits", "Senthil Kumar", "Net 45"], ["Gearpack Industries", "Farah Ali", "Advance 50%"], ["Herbal Labs India", "Dr. Anil Rao", "Net 30"]] as const)
    suppliers.push(await prisma.supplier.create({ data: { name, contact, terms, email: `${contact.split(" ")[0].toLowerCase()}@${name.split(" ")[0].toLowerCase()}.example.com`, phone: `+91 9${int(100000000, 999999999)}`, gstin: `29AAAC${int(1000, 9999)}Q1Z${int(1, 9)}`, address: pick(CITIES)[0] } }));
  const poStatuses = ["received", "received", "partial", "sent", "draft", "cancelled"];
  for (let i = 0; i < 8; i++) {
    const s = suppliers[i % suppliers.length];
    const lines = Array.from({ length: int(2, 4) }, () => { const v = pick(variants); const qty = int(10, 60); return { variantId: v.id, sku: v.sku, title: `${v.name} (${v.title})`, qty, received: 0, cost: Math.round(v.price * 0.55) }; });
    const status = poStatuses[i % poStatuses.length];
    for (const l of lines) l.received = status === "received" ? l.qty : status === "partial" ? Math.floor(l.qty / 2) : 0;
    const po = await prisma.purchaseOrder.create({ data: { number: `PO-${1001 + i}`, supplierId: s.id, warehouseId: whMain.id, status, lines: js(lines), total: lines.reduce((a, l) => a + l.qty * l.cost, 0), expectedAt: ago(-int(2, 15)), createdAt: ago(int(5, 60)) } });
    if (status === "received" || status === "partial") {
      await prisma.goodsReceipt.create({ data: { poId: po.id, lines: js(lines.map(l => ({ variantId: l.variantId, qty: l.received }))), note: status === "partial" ? "Rest arriving next week" : "All received in good condition", createdAt: ago(int(1, 4)) } });
      await prisma.supplierPayment.create({ data: { supplierId: s.id, amount: Math.round(po.total * (status === "received" ? 1 : 0.5)), method: "NEFT", ref: `UTR${int(10000000, 99999999)}`, poNumber: po.number, createdAt: ago(int(0, 10)) } });
    }
  }

  /* ---------- vendors settlements ---------- */
  for (const [k, period] of ["2026-09", "2026-10", "2026-11"].entries()) {
    const gross = int(40000, 120000); const commission = Math.round(gross * 0.12);
    await prisma.vendorSettlement.create({ data: { vendorId: vendor.id, period, gross, commission, payout: gross - commission, status: k < 2 ? "paid" : "pending", paidAt: k < 2 ? ago(40 - k * 30) : null } });
  }

  /* ---------- reviews ---------- */
  const reviewText = [["Love it", "Exactly as pictured and arrived quickly."], ["Great value", "Feels premium for the price."], ["Good but", "Quality is fine, packaging could be better."], ["Not for me", "Didn't match the description, returning."], ["Superb", "Second time buying this, gifting one too."]];
  const allProducts = await prisma.product.findMany({ select: { id: true } });
  for (let i = 0; i < 70; i++) {
    const [title, body] = pick(reviewText);
    await prisma.review.create({ data: { productId: pick(allProducts).id, customerId: pick(customers).id, rating: title === "Not for me" ? 2 : title === "Good but" ? 3 : int(4, 5), title, body, status: i < 12 ? "pending" : i < 15 ? "rejected" : "approved", reply: i > 60 ? "Thanks for shopping with Bloom!" : null, createdAt: ago(int(0, 80)) } });
  }

  /* ---------- support tickets ---------- */
  const topics = ["Order & delivery", "Returns & refunds", "Payments", "Account", "Product question"];
  for (let i = 0; i < 24; i++) {
    const c = pick(customers); const ord = await prisma.order.findFirst({ where: { customerId: c.id }, select: { number: true } });
    const topic = pick(topics);
    const t = await prisma.ticket.create({ data: { number: `TK${5001 + i}`, customerId: c.id, email: c.email, name: c.name, kind: i % 5 === 0 ? "complaint" : "query", topic, subject: pick(["Where is my order?", "Refund not received yet", "Payment deducted twice", "Change delivery address", "Is this compatible with iPhone?", "Wrong size delivered"]), orderNumber: ord?.number, priority: pick(["low", "normal", "normal", "high", "urgent"]), status: pick(["open", "open", "pending", "on_hold", "resolved", "closed"]), assignee: chance(0.6) ? "Tara Iyer" : null, createdAt: ago(int(0, 30), int(0, 20)) } });
    await prisma.ticketMessage.create({ data: { ticketId: t.id, from: "customer", author: c.name, body: "Hi, could you please help me with this? Thanks.", createdAt: t.createdAt } });
    if (t.status !== "open") await prisma.ticketMessage.create({ data: { ticketId: t.id, from: "staff", author: "Tara Iyer", body: "Thanks for reaching out. I've checked this and shared an update on your order.", createdAt: new Date(t.createdAt.getTime() + 3 * 36e5) } });
  }

  /* ---------- marketing extras ---------- */
  await prisma.discountRule.create({ data: { name: "Monsoon audio sale", kind: "category", target: "electronics-audio", type: "pct", value: 15, startsAt: ago(5), endsAt: ago(-10) } });
  await prisma.discountRule.create({ data: { name: "VIP extra 10%", kind: "group", target: "VIP", type: "pct", value: 10 } });
  await prisma.discountRule.create({ data: { name: "₹500 off above ₹10,000", kind: "cart-value", target: "10000", type: "flat", value: 500, active: false } });
  await prisma.flashSale.create({ data: { name: "Weekend flash: travel", discount: 30, productIds: js(allProducts.slice(24, 28).map(p => p.id)), startsAt: ago(-2), endsAt: ago(-4) } });
  await prisma.flashSale.create({ data: { name: "Midnight audio drop", discount: 20, productIds: js(allProducts.slice(0, 2).map(p => p.id)), startsAt: ago(10), endsAt: ago(9), active: false } });
  for (const [name, channel, status, audience] of [["Winter wardrobe edit", "email", "sent", "all"], ["Your bag misses you", "whatsapp", "sent", "abandoned-cart"], ["VIP early access", "email", "scheduled", "group:VIP"], ["Flash sale SMS blast", "sms", "draft", "all"]] as const)
    await prisma.campaign.create({ data: { name, channel, status, audience, subject: channel === "email" ? name : null, message: `${name}: new picks for you at Bloom. Shop now.`, scheduledAt: status === "scheduled" ? ago(-3) : null, sentAt: status === "sent" ? ago(int(3, 20)) : null, stats: js(status === "sent" ? { sent: 4200, delivered: 4105, opened: 1630, clicked: 402, orders: 61, revenue: 238000 } : {}), createdAt: ago(int(5, 30)) } });
  for (let i = 0; i < 14; i++) {
    const c = pick(customers); const its = [pick(variants), pick(variants)];
    await prisma.abandonedCart.create({ data: { customerId: c.id, email: c.email, items: js(its.map(v => ({ name: v.name, qty: 1, price: v.price }))), value: its.reduce((s, v) => s + v.price, 0), recovered: i < 4, remindedAt: i < 8 ? ago(int(0, 3)) : null, createdAt: ago(int(0, 14)) } });
  }
  for (let i = 0; i < 10; i++) await prisma.referral.create({ data: { referrerId: customers[i].id, refereeEmail: `friend${i}@example.com`, status: pick(["invited", "joined", "ordered", "rewarded"]), createdAt: ago(int(1, 50)) } });
  for (const c of customers.slice(0, 20)) await prisma.loyaltyEntry.create({ data: { customerId: c.id, points: 250, reason: "Welcome bonus", createdAt: c.createdAt } });
  // demo orders spend points at random: give those customers an opening balance so nobody ends up below zero
  for (const b of await prisma.loyaltyEntry.groupBy({ by: ["customerId"], _sum: { points: true } })) {
    const short = -(b._sum.points ?? 0); if (short <= 0) continue;
    const c = customers.find(x => x.id === b.customerId);
    await prisma.loyaltyEntry.create({ data: { customerId: b.customerId, points: short, reason: "Opening balance", createdAt: c?.createdAt ?? new Date() } });
  }

  /* ---------- storefront content ---------- */
  const pages: [string, string, string][] = [["About Bloom", "about", "Bloom is an online store by Subupee Infotech, bringing together electronics, fashion, home and more."], ["Privacy policy", "privacy", "Template policy text. Have it reviewed before going live."], ["Terms of service", "terms", "Template terms text."], ["Shipping policy", "shipping", "Metro cities 1–2 days, other cities 3–5 days."], ["Returns policy", "returns", "30-day returns on most items."], ["FAQ", "faq", FAQS.map((f: string[]) => `Q: ${f[1]}\nA: ${f[2]}`).join("\n\n")]];
  for (const [title, slug, content] of pages) await prisma.page.create({ data: { title, slug, content, seoTitle: `${title} | Bloom` } });
  await prisma.page.create({ data: { title: "Diwali gift guide", slug: "diwali-gift-guide", content: "Draft landing page.", status: "draft" } });
  for (const [i, [title, subtitle, image]] of ([["Go further. Shop in bloom.", "New season picks across every category", PRODUCTS[0].gallery[0]], ["Travel light", "Up to 30% off bags and travel gear", PRODUCTS[24].gallery[0]], ["Glow season", "Skincare gift sets from ₹999", PRODUCTS[7].gallery[0]]] as const).entries())
    await prisma.banner.create({ data: { title, subtitle, image, link: i === 0 ? "/shop" : i === 1 ? "/category/travel" : "/category/beauty", placement: i === 0 ? "home-hero" : "home-promo", position: i } });
  for (const [i, [label, href]] of [["Shop", "/shop"], ["Categories", "/shop"], ["Deals", "/#deals"], ["Brands", "/brands"], ["Orders", "/account/orders"], ["Moments", "/#moments"]].entries()) await prisma.navItem.create({ data: { menu: "header", label, href, position: i } });
  for (const [i, [label, href]] of [["Help centre", "/faq"], ["Contact us", "/contact"], ["About Bloom", "/about"], ["Privacy", "/policies/privacy"], ["Terms", "/policies/terms"], ["Returns", "/policies/returns"]].entries()) await prisma.navItem.create({ data: { menu: "footer", label, href, position: i } });
  for (const [i, [type, title, visible]] of ([["hero", "Hero banner", true], ["categories", "Shop by category", true], ["trending", "Trending now", true], ["flash-sale", "Deals of the day", true], ["new-arrivals", "New arrivals", true], ["best-sellers", "Best sellers", true], ["brands", "Top brands", true], ["moments", "Bloom Moments", true], ["testimonials", "What shoppers say", true], ["recommended", "Recommended for you", true], ["app", "Get the app", true], ["newsletter", "Newsletter", false]] as const).entries())
    await prisma.homeSection.create({ data: { type, title, position: i, visible } });

  /* ---------- integrations (none connected in this demo) ---------- */
  for (const [kind, provider, name] of [["payment", "razorpay", "Razorpay"], ["payment", "stripe", "Stripe"], ["payment", "payu", "PayU"], ["payment", "phonepe", "PhonePe"], ["shipping", "shiprocket", "Shiprocket"], ["shipping", "delhivery", "Delhivery"], ["shipping", "bluedart", "Blue Dart"], ["email", "sendgrid", "SendGrid"], ["email", "ses", "Amazon SES"], ["sms", "twilio", "Twilio"], ["sms", "msg91", "MSG91"], ["whatsapp", "gupshup", "Gupshup"], ["whatsapp", "meta", "WhatsApp Cloud API"]] as const)
    await prisma.integration.create({ data: { kind, provider, name } });
  await prisma.webhook.create({ data: { url: "https://example.com/hooks/bloom-orders", events: js(["order.created", "order.shipped"]), secret: "whsec_demo_" + Math.random().toString(36).slice(2, 10), active: false } });

  /* ---------- notifications & activity ---------- */
  for (const [title, body, href] of [["Low stock", "Running Shoes (UK 8) has 2 left at BLR1", "/inventory/low-stock"], ["New return request", "A customer requested a return", "/returns"], ["Payment failed", "A card payment was declined", "/payments/transactions?status=failed"], ["New ticket", "Payment deducted twice: urgent", "/support/tickets"]] as const)
    await prisma.notification.create({ data: { title, body, href, createdAt: ago(0, int(1, 30)) } });
  for (let i = 0; i < 20; i++) { const s = pick(staff); await prisma.activityLog.create({ data: { staffId: s.id, staffName: s.name, action: pick(["order.status", "product.update", "coupon.create", "inventory.adjust", "ticket.reply"]), entity: "demo", summary: pick(["Moved an order to Packing", "Updated product price", "Created coupon WEEKEND10", "Adjusted stock after cycle count", "Replied to a ticket"]), createdAt: ago(int(0, 14), int(0, 23)) } }); }

  await importShopContent(prisma); // full shop pages, footer columns and homepage sections

  const counts = { products: PRODUCTS.length, variants: variants.length, customers: customers.length, orders: orderNo, returns: retNo, refunds: refNo };
  console.log("Seeded demo data:", counts);
  console.log(`Owner sign-in: ${ownerEmail} (password is SEED_OWNER_PASSWORD in .env)`);
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
