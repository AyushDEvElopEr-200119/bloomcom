/* Copies the B2C shop's current content into the database so it can be edited in Supervision:
   policy / FAQ / About pages, the footer menu columns and the full list of homepage sections.
   Safe to run more than once: it only replaces the short placeholder content the demo seed created,
   never anything a person has edited. Run with `npm run content:import` (the seed also runs it). */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

/* Every homepage section of the shop, in its designed order (Storefront › Homepage).
   Hiding or reordering applies within each chapter of the page. */
export const SHOP_SECTIONS: [type: string, title: string][] = [
  ["hero", "Hero banner"], ["order-tracker", "Your live order"], ["member-teaser", "Member invite"], ["new-this-week", "New this week"],
  ["stories", "Stories"], ["perks", "Perks"], ["occasions", "Shop by occasion"], ["categories", "Shop by category"],
  ["product-grid", "Featured picks"], ["trending", "What everyone's adding"], ["new-arrivals", "New arrivals"], ["daily-drop", "Daily drop"],
  ["marquee", "Offer ticker"], ["promo-banners", "Promo banners"], ["flash-sale", "Scroll the steals ⚡"], ["festive-deals", "Festive deals"],
  ["compare", "Compare"], ["lookbook", "Shop the look"], ["price-watch", "Price watch"], ["best-sellers", "Best sellers"],
  ["card-story", "Tap-to-pay story"], ["stats", "Store stats"],
  ["shot-by-you", "Shot by you"], ["testimonials", "What shoppers say"], ["brands", "Top brands"], ["moments", "Bloom Moments"],
  ["recommended", "Recommended for you"], ["recently-viewed", "Recently viewed"], ["faq", "FAQ"], ["app", "Get the app"], ["smart-search", "Smart search"], ["newsletter", "Newsletter"],
];
const SEED_SECTION_TYPES = ["hero", "categories", "trending", "flash-sale", "new-arrivals", "best-sellers", "brands", "moments", "testimonials", "recommended", "app", "newsletter"];
const SEED_FOOTER = ["Help centre", "Contact us", "About Bloom", "Privacy", "Terms", "Returns"];
const FOOTER: [string, [string, string][]][] = [
  ["NEED HELP?", [["Contact us", "/contact"], ["FAQ", "/faq"], ["Track order", "/account/orders"], ["Support tickets", "/account/support"], ["Shipping", "/policies/shipping"]]],
  ["COMPANY", [["About us", "/about"], ["Brands", "/brands"], ["Bloom points", "/account/points"], ["Careers", "/about#careers"]]],
  ["POLICIES", [["Privacy policy", "/policies/privacy"], ["Terms & conditions", "/policies/terms"], ["Returns & refunds", "/policies/returns"], ["Cancellation", "/policies/cancellation"], ["Cookie policy", "/policies/cookies"]]],
];
/* the one-line placeholders the demo seed wrote */
const isPlaceholder = (c: string) => !c.includes("## ") && (c.length < 160 || c.startsWith("Q: "));

export async function importShopContent(prisma: PrismaClient) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const { pages } = JSON.parse(fs.readFileSync(path.join(dir, "shop-content.json"), "utf8")) as { pages: { slug: string; title: string; content: string }[] };
  const done: string[] = [];

  for (const p of pages) {
    const cur = await prisma.page.findUnique({ where: { slug: p.slug } });
    if (!cur) { await prisma.page.create({ data: { ...p, status: "published", seoTitle: `${p.title.replace("{store}", "Bloom")} | Bloom` } }); done.push(`page ${p.slug} added`); }
    else if (isPlaceholder(cur.content)) { await prisma.page.update({ where: { id: cur.id }, data: { title: p.title, content: p.content } }); done.push(`page ${p.slug} filled`); }
  }

  const footer = await prisma.navItem.findMany({ where: { menu: "footer" } });
  if (!footer.length || (footer.length === SEED_FOOTER.length && footer.every(f => SEED_FOOTER.includes(f.label) && !f.parentId))) {
    await prisma.navItem.deleteMany({ where: { menu: "footer" } });
    for (const [i, [label, links]] of FOOTER.entries()) {
      const col = await prisma.navItem.create({ data: { menu: "footer", label, href: "/", position: i } });
      for (const [j, [l, href]] of links.entries()) await prisma.navItem.create({ data: { menu: "footer", label: l, href, position: j, parentId: col.id } });
    }
    done.push("footer menu columns");
  }

  const sections = await prisma.homeSection.findMany();
  const isSeed = sections.length === SEED_SECTION_TYPES.length && sections.every(s => SEED_SECTION_TYPES.includes(s.type));
  if (!sections.length || isSeed) {
    await prisma.homeSection.deleteMany({});
    for (const [i, [type, title]] of SHOP_SECTIONS.entries()) await prisma.homeSection.create({ data: { type, title, position: i, visible: true } });
    done.push("homepage sections");
  } else {
    let pos = Math.max(...sections.map(s => s.position)) + 1;
    for (const [type, title] of SHOP_SECTIONS) if (!sections.some(s => s.type === type)) { await prisma.homeSection.create({ data: { type, title, position: pos++, visible: true } }); done.push(`section ${type}`); }
  }
  return done;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const prisma = new PrismaClient();
  importShopContent(prisma).then(d => console.log(d.length ? `Imported: ${d.join(", ")}` : "Nothing to import: content was already set up or edited.")).finally(() => prisma.$disconnect());
}
