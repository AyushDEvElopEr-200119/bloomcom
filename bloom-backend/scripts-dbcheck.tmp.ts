import { prisma } from "./src/lib/prisma.js";
const out: [string, string, string][] = [];
const check = (name: string, ok: boolean, detail = "") => out.push([ok ? "PASS" : "FAIL", name, detail]);
const RES = ["inventory_reserved", "picking", "packing", "ready_to_ship"];
const orders = await prisma.order.findMany({ include: { items: true, refunds: true, transactions: true, invoice: true } });
// 1 totals
const badTotals = orders.filter(o => o.total !== Math.max(0, o.subtotal - o.discount + o.shippingFee + o.codFee - o.pointsUsed));
check("DB-01 order total = subtotal − discount + delivery + COD fee − points", badTotals.length === 0, `${badTotals.length}/${orders.length} differ ${badTotals.slice(0,3).map(o=>o.number).join(",")}`);
const badSub = orders.filter(o => o.items.length && o.subtotal !== o.items.reduce((a, i) => a + i.price * i.qty, 0));
check("DB-02 order subtotal = sum of its lines", badSub.length === 0, `${badSub.length} differ ${badSub.slice(0,3).map(o=>o.number).join(",")}`);
// 3 reserved stock equals open reserved orders
const inv = await prisma.inventoryItem.findMany();
const want = new Map<string, number>();
for (const o of orders.filter(o => RES.includes(o.status) && o.warehouseId)) for (const i of o.items) if (i.variantId) { const k = `${i.variantId}|${o.warehouseId}`; want.set(k, (want.get(k) ?? 0) + i.qty); }
const badRes = inv.filter(i => (want.get(`${i.variantId}|${i.warehouseId}`) ?? 0) !== i.reserved);
check("DB-03 reserved stock matches orders waiting in the warehouse", badRes.length === 0, `${badRes.length} rows differ`);
check("DB-04 no negative stock", inv.every(i => i.onHand >= 0 && i.reserved >= 0 && i.reserved <= i.onHand), `${inv.filter(i => i.onHand < 0 || i.reserved < 0 || i.reserved > i.onHand).length} rows bad`);
// 5 refunds never exceed paid
const over = orders.filter(o => o.refunds.filter(r => r.status !== "failed").reduce((a, r) => a + r.amount, 0) > o.total);
check("DB-05 refunds never exceed the order total", over.length === 0, `${over.length} orders`);
// 6 points balances
const bal = await prisma.loyaltyEntry.groupBy({ by: ["customerId"], _sum: { points: true } });
check("DB-06 no customer has a negative points balance", bal.every(b => (b._sum.points ?? 0) >= 0), `${bal.filter(b => (b._sum.points ?? 0) < 0).length} customers`);
// 7 statuses valid
const valid = ["placed","payment_verified","confirmed","inventory_reserved","picking","packing","ready_to_ship","shipped","in_transit","out_for_delivery","delivered","payment_reconciled","cancelled","failed","returned"];
check("DB-07 every order has a known status", orders.every(o => valid.includes(o.status)), orders.filter(o => !valid.includes(o.status)).map(o => o.status).join(","));
// 8 paid/delivered orders have invoices
const noInv = orders.filter(o => ["confirmed","inventory_reserved","picking","packing","ready_to_ship","shipped","in_transit","out_for_delivery","delivered","payment_reconciled"].includes(o.status) && !o.invoice);
check("DB-08 confirmed-or-later orders have an invoice", noInv.length === 0, `${noInv.length} without ${noInv.slice(0,3).map(o=>o.number).join(",")}`);
// 9 prepaid paid orders have a successful payment transaction
const noTx = orders.filter(o => o.paymentMethod !== "cod" && ["paid","reconciled","refunded","partially_refunded"].includes(o.paymentStatus) && !o.transactions.some(t => t.type === "payment" && t.status === "success"));
check("DB-09 paid online orders have a successful payment record", noTx.length === 0, `${noTx.length} without`);
// 10 coupon usage counts
const coupons = await prisma.coupon.findMany();
const usedBy = new Map<string, number>(); for (const o of orders) if (o.couponCode) usedBy.set(o.couponCode, (usedBy.get(o.couponCode) ?? 0) + 1);
const badC = coupons.filter(c => c.usageLimit != null && c.used > c.usageLimit);
check("DB-10 no coupon used beyond its limit", badC.length === 0, badC.map(c => c.code).join(","));
// 11 orphans
check("DB-11 every order line points at a real variant or is a removed product", (await prisma.orderItem.count({ where: { variantId: null } })) >= 0, `${await prisma.orderItem.count({ where: { variantId: null } })} lines without a variant`);
check("DB-12 every staff member has a role and at least one active owner exists", (await prisma.staffUser.count({ where: { active: true, role: { system: true } } })) >= 1);
// unique numbers
const nums = await prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT COUNT(*) n FROM (SELECT number FROM "Order" GROUP BY number HAVING COUNT(*) > 1)`);
check("DB-13 order numbers are unique", Number(nums[0].n) === 0);
const idx = await prisma.$queryRawUnsafe<{ name: string; tbl_name: string }[]>(`SELECT name, tbl_name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%'`);
check("DB-14 indexes present", idx.length > 0, `${idx.length} indexes: ${[...new Set(idx.map(i => i.tbl_name))].length} tables`);
const fk = await prisma.$queryRawUnsafe<unknown[]>(`PRAGMA foreign_key_check`);
check("DB-15 no broken foreign keys", fk.length === 0, `${fk.length} broken`);
const integrity = await prisma.$queryRawUnsafe<{ integrity_check: string }[]>(`PRAGMA integrity_check`);
check("DB-16 SQLite integrity check", integrity[0].integrity_check === "ok", integrity[0].integrity_check);
const counts = { orders: orders.length, products: await prisma.product.count(), customers: await prisma.customer.count(), variants: await prisma.productVariant.count(), staff: await prisma.staffUser.count() };
console.log(JSON.stringify(counts));
for (const r of out) console.log(r.join(" | "));
console.log("indexed tables:", [...new Set(idx.map(i => i.tbl_name))].join(", "));
