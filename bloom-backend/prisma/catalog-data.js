// Copied from the storefront (masterecom-main/lib/data/seed.js) so the API seeds the same Bloom catalogue. DEMO DATA.
// Photos reuse Unsplash images already used elsewhere in this project, so nothing breaks.
const u = (id, w = 700, extra = "") => `https://images.unsplash.com/${id}?w=${w}&q=80&auto=format&fit=crop${extra}`;
export const img = u;
export const slugify = s => s.toLowerCase().replace(/&/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const categories = [
  { name: "Electronics", img: u("photo-1498049794561-7780e7231661"), subs: ["Audio", "Wearables", "Cameras"] },
  { name: "Fashion", img: u("photo-1445205170230-053b83016050"), subs: ["Footwear", "Clothing", "Accessories"] },
  { name: "Home & Living", img: u("photo-1484101403633-562f891dc89a"), subs: ["Lighting", "Decor", "Kitchen"] },
  { name: "Travel", img: u("photo-1488646953014-85cb44e25828"), subs: ["Bags", "Travel gear"] },
  { name: "Beauty", img: u("photo-1596462502278-27bfdc403348"), subs: ["Skincare", "Gift sets"] },
  { name: "Sports", img: u("photo-1517649763962-0c623066013b"), subs: ["Running", "Yoga & fitness"] },
].map(c => ({ ...c, slug: slugify(c.name), subs: c.subs.map(s => ({ name: s, slug: slugify(s) })) }));

export const brands = [
  ["Aurora Audio", "Sound you can feel. Studio-tuned audio for everyday listening.", "Bengaluru, 2014"],
  ["Northwind", "Smart wearables and cameras built for people on the move.", "Pune, 2016"],
  ["Kora Living", "Handmade lighting and decor from small Indian studios.", "Jaipur, 2012"],
  ["Wanderly", "Bags and travel gear designed for light packing.", "Mumbai, 2018"],
  ["Lumière", "Clean skincare made with botanicals and no harsh fillers.", "Goa, 2017"],
  ["Stride", "Running and training gear tested on Indian roads.", "Delhi, 2015"],
  ["Threadline", "Everyday clothing and footwear in breathable fabrics.", "Tiruppur, 2011"],
  ["Pixel & Co", "Gadgets and accessories that look as good as they work.", "Hyderabad, 2019"],
].map(([name, about, since], i) => ({ id: i + 1, name, slug: slugify(name), about, since, hue: [338, 18, 28, 200, 300, 150, 40, 260][i] }));

// Colour variants reuse the photo with a CSS filter, so no extra images are needed.
export const COLORS = {
  black: { name: "Midnight", hex: "#1d1d1c", f: "grayscale(1) brightness(.7)" },
  orig: { name: "Original", hex: "#F5A524", f: "none" },
  red: { name: "Crimson", hex: "#C8102E", f: "hue-rotate(-40deg) saturate(1.3)" },
  blue: { name: "Ocean", hex: "#2f6fdf", f: "hue-rotate(180deg)" },
  green: { name: "Sage", hex: "#5e9c6a", f: "hue-rotate(90deg) saturate(.8)" },
};

const PH = {
  headphones: "photo-1505740420928-5e560c06d30e", watch: "photo-1523275335684-37898b6baf30", sneakers: "photo-1542291026-7eec264c27ff",
  camera: "photo-1526170375885-4d8ecf77b99f", lamp: "photo-1507473885765-e6ed057f782c", backpack: "photo-1553062407-98eeb64c6a62",
  sunglasses: "photo-1572635196237-14b3f281503f", skincare: "photo-1556228578-8c89e6adf883", running: "photo-1606107557195-0e29a4b5b4aa",
  speaker: "photo-1608043152269-423dbba4e7e1", shirt: "photo-1596755094514-f87e34085b2c", yoga: "photo-1601925260368-ae2f83cf8b7f",
  wearable: "photo-1524805444758-089113d48a6d", gifts: "photo-1513885535751-8b9238bd345a", home: "photo-1484101403633-562f891dc89a",
  fashion: "photo-1445205170230-053b83016050", beauty: "photo-1596462502278-27bfdc403348", tech: "photo-1498049794561-7780e7231661",
  travel: "photo-1488646953014-85cb44e25828", style: "photo-1483985988355-763728e1935b",
};

// [id, name, category, sub, brand, price, mrp, rating, photo, badge, colours, sizes, stock, daysAgo, crop]
const raw = [
  [1, "Wireless Headphones", "Electronics", "Audio", "Aurora Audio", 7999, 11999, 4.6, "headphones", "Bestseller", ["orig", "black", "blue"], null, 42, 120],
  [2, "Smart Watch Series 5", "Electronics", "Wearables", "Northwind", 14999, 19999, 4.4, "watch", null, ["orig", "black", "red"], ["40mm", "44mm"], 18, 90],
  [3, "Leather Sneakers", "Fashion", "Footwear", "Threadline", 4499, 5999, 4.5, "sneakers", "New", ["red", "orig", "blue", "green"], ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"], 60, 6],
  [4, "Instant Camera", "Electronics", "Cameras", "Northwind", 6499, 7999, 4.3, "camera", null, ["orig", "green", "blue"], null, 9, 150],
  [5, "Ceramic Table Lamp", "Home & Living", "Lighting", "Kora Living", 2299, 3499, 4.7, "lamp", null, ["orig", "black"], null, 25, 60],
  [6, "Travel Backpack", "Travel", "Bags", "Wanderly", 3299, 4599, 4.5, "backpack", "-28%", ["orig", "black", "green"], ["20L", "30L"], 33, 80],
  [7, "Classic Sunglasses", "Fashion", "Accessories", "Threadline", 1899, 2999, 4.2, "sunglasses", null, ["orig", "black"], null, 70, 200],
  [8, "Skincare Gift Set", "Beauty", "Gift sets", "Lumière", 2799, 3999, 4.8, "skincare", "Gift", ["orig"], null, 14, 40],
  [9, "Running Shoes", "Sports", "Running", "Stride", 5299, 6999, 4.6, "running", "New", ["orig", "blue", "black"], ["UK 6", "UK 7", "UK 8", "UK 9"], 4, 4],
  [10, "Bluetooth Speaker", "Electronics", "Audio", "Aurora Audio", 3499, 4999, 4.4, "speaker", null, ["orig", "black", "red"], null, 51, 100],
  [11, "Linen Shirt", "Fashion", "Clothing", "Threadline", 1799, 2499, 4.3, "shirt", null, ["orig", "blue", "green"], ["S", "M", "L", "XL"], 88, 30],
  [12, "Yoga Mat", "Sports", "Yoga & fitness", "Stride", 1299, 1999, 4.7, "yoga", null, ["green", "orig", "blue"], null, 120, 70],
  [13, "Noise-cancelling Earbuds", "Electronics", "Audio", "Aurora Audio", 5999, 8999, 4.5, "headphones", "Trending", ["black", "orig"], null, 37, 12, "&crop=top&h=900"],
  [14, "Fitness Band Lite", "Electronics", "Wearables", "Pixel & Co", 2499, 3999, 4.1, "wearable", "New", ["black", "blue", "red"], null, 64, 3],
  [15, "Mirrorless Camera Kit", "Electronics", "Cameras", "Northwind", 54999, 64999, 4.7, "camera", null, ["black", "orig"], null, 6, 45, "&crop=bottom&h=900"],
  [16, "Desk Speaker Pair", "Electronics", "Audio", "Pixel & Co", 4299, 5999, 4.2, "speaker", null, ["black", "orig"], null, 0, 160, "&crop=top&h=900"],
  [17, "Canvas High-tops", "Fashion", "Footwear", "Threadline", 2999, 3999, 4.4, "sneakers", null, ["blue", "black", "orig"], ["UK 6", "UK 7", "UK 8", "UK 9"], 40, 20, "&crop=bottom&h=900"],
  [18, "Oxford Cotton Shirt", "Fashion", "Clothing", "Threadline", 1999, 2799, 4.5, "shirt", "Bestseller", ["blue", "orig"], ["S", "M", "L", "XL"], 55, 95, "&crop=top&h=900"],
  [19, "Everyday Denim Jacket", "Fashion", "Clothing", "Threadline", 3499, 4999, 4.3, "fashion", "Trending", ["blue", "black"], ["S", "M", "L"], 22, 9],
  [20, "Aviator Sunglasses", "Fashion", "Accessories", "Pixel & Co", 2299, 3299, 4.4, "sunglasses", null, ["black", "orig", "green"], null, 3, 50, "&crop=top&h=900"],
  [21, "Woven Floor Lamp", "Home & Living", "Lighting", "Kora Living", 5499, 7499, 4.6, "lamp", "New", ["orig", "black"], null, 11, 5, "&crop=top&h=1200"],
  [22, "Linen Cushion Set", "Home & Living", "Decor", "Kora Living", 1499, 2199, 4.5, "home", null, ["orig", "green", "blue"], null, 48, 75],
  [23, "Stoneware Dinner Set", "Home & Living", "Kitchen", "Kora Living", 3999, 5499, 4.7, "gifts", "Bestseller", ["orig", "blue"], null, 19, 110],
  [24, "Scented Candle Trio", "Home & Living", "Decor", "Lumière", 999, 1499, 4.8, "gifts", "Gift", ["orig", "red"], null, 90, 15, "&crop=top&h=900"],
  [25, "Carry-on Spinner", "Travel", "Bags", "Wanderly", 8999, 12999, 4.6, "travel", "Trending", ["black", "blue", "orig"], ["Cabin", "Medium"], 13, 25],
  [26, "Packing Cube Set", "Travel", "Travel gear", "Wanderly", 1299, 1899, 4.5, "backpack", null, ["green", "orig", "black"], null, 75, 35, "&crop=top&h=900"],
  [27, "Weekender Duffel", "Travel", "Bags", "Wanderly", 4499, 5999, 4.4, "backpack", "New", ["orig", "black"], null, 8, 2, "&crop=bottom&h=900"],
  [28, "Neck Pillow & Eye Mask", "Travel", "Travel gear", "Wanderly", 899, 1299, 4.2, "travel", null, ["blue", "orig"], null, 110, 140, "&crop=bottom&h=900"],
  [29, "Vitamin C Serum", "Beauty", "Skincare", "Lumière", 1199, 1599, 4.6, "beauty", "Bestseller", ["orig"], null, 66, 85],
  [30, "Night Repair Cream", "Beauty", "Skincare", "Lumière", 1499, 1999, 4.5, "skincare", null, ["orig"], null, 2, 55, "&crop=top&h=900"],
  [31, "Self-care Hamper", "Beauty", "Gift sets", "Lumière", 3499, 4499, 4.9, "gifts", "Gift", ["orig", "red"], null, 17, 8, "&crop=bottom&h=900"],
  [32, "Trail Running Shoes", "Sports", "Running", "Stride", 6299, 7999, 4.5, "running", "Trending", ["green", "black", "orig"], ["UK 7", "UK 8", "UK 9", "UK 10"], 21, 18, "&crop=top&h=900"],
  [33, "Running Vest", "Sports", "Running", "Stride", 1599, 2299, 4.3, "fashion", null, ["black", "blue"], ["S", "M", "L"], 44, 65, "&crop=bottom&h=1000"],
  [34, "Cork Yoga Blocks", "Sports", "Yoga & fitness", "Stride", 899, 1299, 4.6, "yoga", null, ["orig", "green"], null, 80, 28, "&crop=top&h=900"],
  [35, "Resistance Band Kit", "Sports", "Yoga & fitness", "Stride", 1199, 1799, 4.4, "yoga", "New", ["red", "blue", "black"], null, 58, 1, "&crop=bottom&h=900"],
  [36, "Smart Home Hub", "Electronics", "Wearables", "Pixel & Co", 3999, 5999, 4.2, "tech", null, ["black", "orig"], null, 27, 130],
];

const DAY = 864e5, NOW = Date.UTC(2026, 11, 1);
export const products = raw.map(([id, name, cat, sub, brandName, price, mrp, rating, ph, badge, colors, sizes, stock, daysAgo, crop = ""]) => {
  const b = brands.find(x => x.name === brandName);
  const photo = PH[ph];
  return {
    id, name, cat, sub, catSlug: slugify(cat), subSlug: slugify(sub), brand: b.name, brandSlug: b.slug,
    sku: `BL-${slugify(cat).slice(0, 3).toUpperCase()}-${String(id).padStart(4, "0")}`,
    price, mrp, rating, badge, stock, createdAt: NOW - daysAgo * DAY,
    sold: Math.round(rating * 120 - id * 9 + (badge === "Bestseller" ? 400 : 0)),
    trending: badge === "Trending" || rating >= 4.7,
    img: u(photo, 700, crop),
    gallery: [u(photo, 1200, crop), u(photo, 1200, "&crop=top&h=1400"), u(photo, 1200, "&crop=bottom&h=1000")],
    colors: colors.map(k => COLORS[k]),
    sizes,
    reviews: Math.round(rating * 97) - id,
    specs: [["Brand", b.name], ["Category", `${cat} › ${sub}`], ["SKU", `BL-${String(id).padStart(4, "0")}`], ["Warranty", cat === "Electronics" ? "1 year" : "30-day returns"], ["Ships from", "Bengaluru warehouse"]],
    desc: `${name} by ${b.name}, designed for everyday life. Premium materials, easy 30-day returns and free delivery on orders above ₹499.`,
  };
});

export const coupons = [
  { code: "BLOOM20", title: "20% off your first order", min: 999, type: "pct", value: 20, max: 1500, expires: "2027-03-31" },
  { code: "FREESHIP", title: "Free delivery on any order", min: 0, type: "ship", value: 0, expires: "2027-01-31" },
  { code: "FLAT300", title: "₹300 off orders above ₹2,999", min: 2999, type: "flat", value: 300, expires: "2027-02-28" },
  { code: "WEEKEND10", title: "10% off weekend orders", min: 1499, type: "pct", value: 10, max: 800, expires: "2026-12-31" },
];

export const testimonials = [
  ["Ananya R.", "Bengaluru", "Ordered on Monday, arrived Tuesday. Packaging was beautiful too."],
  ["Kabir S.", "Pune", "Return pickup was booked in two taps and the refund came in two days."],
  ["Meera P.", "Chennai", "The points add up fast. My last order was half paid with them."],
];

export const faqs = [
  ["Orders", "How do I track my order?", "Go to My account › Orders and open any order. You'll see each stage live, from confirmation to delivery."],
  ["Orders", "Can I cancel an order?", "Yes, until it's shipped. Open the order and choose Cancel order. Prepaid refunds go back to the original method."],
  ["Returns", "What is the return window?", "Most items can be returned within 30 days of delivery. Open the order and choose Return or Exchange."],
  ["Returns", "When will I get my refund?", "Refunds are started once the return passes quality check, usually within 48 hours of pickup. Banks take 3–7 working days."],
  ["Payments", "Which payment methods do you accept?", "Cards, UPI, net banking, wallets and cash on delivery for orders up to ₹10,000."],
  ["Payments", "Is cash on delivery available?", "Yes, for most PIN codes on orders up to ₹10,000. A ₹49 handling fee applies."],
  ["Delivery", "How long does delivery take?", "Metro cities get delivery in 1–2 days, other cities in 3–5 days. Express delivery is available at checkout."],
  ["Account", "What are Bloom points?", "You earn 5 points for every ₹100 spent. 1 point = ₹1 off a future order, up to 50% of the order value."],
];

export const demoAddresses = [
  { id: "a1", label: "Home", name: "Priya Sharma", phone: "9876543210", line: "12, 5th Cross, Indiranagar", city: "Bengaluru", state: "Karnataka", pin: "560038", def: true },
  { id: "a2", label: "Work", name: "Priya Sharma", phone: "9876543210", line: "Level 3, Prestige Tech Park, Outer Ring Road", city: "Bengaluru", state: "Karnataka", pin: "560103", def: false },
];
