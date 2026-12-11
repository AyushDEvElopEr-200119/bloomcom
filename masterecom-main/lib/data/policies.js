// DEMO CONTENT — template policy text for a Bloom store. Each business must review it with its own legal advisor.
import { brand } from "@/lib/brand";
const B = brand.name, E = brand.email;
export const policies = [
  { slug: "privacy", title: "Privacy policy", updated: "1 December 2026", sections: [
    ["What we collect", [`When you shop at ${B} we collect your name, email, phone number and delivery addresses, the orders you place, and basic device data such as browser type.`, "We never store full card numbers. Payments are handled by certified payment gateways."]],
    ["How we use it", ["To process and deliver orders, send order updates, provide support, prevent fraud, and, with your consent, send offers.", "We use aggregated data to improve the store."]],
    ["Sharing", ["We share only what's needed with delivery partners, payment gateways and service providers who work for us. We don't sell your data."]],
    ["Your choices", ["You can view and update your details in My account, unsubscribe from marketing at any time, and ask us to delete your account by writing to " + E + "."]],
    ["Retention and security", ["We keep order records as long as tax law requires and protect data with encryption in transit and strict access controls."]],
  ] },
  { slug: "terms", title: "Terms & conditions", updated: "1 December 2026", sections: [
    ["Using this store", [`By using ${B} you agree to these terms. You must be 18 or older, or shop with a parent's consent.`]],
    ["Prices and availability", ["Prices include GST unless stated. We may correct pricing errors and cancel affected orders with a full refund. Stock is confirmed only when your order is confirmed."]],
    ["Orders", ["An order is a request to buy. A contract is formed when we confirm the order by email or SMS."]],
    ["Accounts", ["Keep your login details safe. You're responsible for activity on your account."]],
    ["Liability", ["We're not liable for indirect losses. Nothing in these terms limits rights you have under consumer protection law."]],
    ["Governing law", ["These terms are governed by the laws of India. Courts in Bengaluru have jurisdiction."]],
  ] },
  { slug: "shipping", title: "Shipping policy", updated: "1 December 2026", sections: [
    ["Delivery times", ["Metro cities: 1–2 days. Other cities: 3–5 days. Remote areas: up to 8 days. Express delivery is available at checkout for most PIN codes."]],
    ["Charges", ["Standard delivery is free on orders over ₹499, otherwise ₹49. Express costs ₹99. Scheduled delivery costs ₹29."]],
    ["Tracking", ["You'll get a tracking link once your order ships. You can also track it any time in My account › Orders."]],
    ["Failed deliveries", ["Our courier will try 3 times. After that the order is returned and refunded, minus delivery charges for prepaid orders."]],
  ] },
  { slug: "returns", title: "Return & refund policy", updated: "1 December 2026", sections: [
    ["Return window", ["Most items can be returned or exchanged within 30 days of delivery, unused and in original packaging with tags."]],
    ["Non-returnable items", ["Opened beauty and personal care products, innerwear, and items marked non-returnable on the product page."]],
    ["How to return", ["Go to My account › Orders, open the order and choose Return or Exchange. We'll schedule a free pickup."]],
    ["Refunds", ["Refunds are issued within 48 hours of the item passing quality check: to the original payment method (3–7 working days), to your bank for COD orders, or instantly as Bloom points."]],
  ] },
  { slug: "cancellation", title: "Cancellation policy", updated: "1 December 2026", sections: [
    ["Before shipping", ["You can cancel any order until it ships, from My account › Orders. Prepaid amounts are refunded in full to the original method."]],
    ["After shipping", ["Shipped orders can't be cancelled. You can refuse delivery or return the item after it arrives."]],
    ["Cancellations by us", [`${B} may cancel orders for stock issues, pricing errors or suspected fraud. You'll be notified and fully refunded.`]],
  ] },
  { slug: "cookies", title: "Cookie policy", updated: "1 December 2026", sections: [
    ["What cookies are", ["Small files stored by your browser that help a site remember you."]],
    ["Cookies we use", ["Essential: keep your bag, sign-in and preferences working. Analytics: help us understand how the store is used. Marketing: only with your consent."]],
    ["This demo", ["This demo stores your bag, orders and account details in your browser's local storage only. Nothing is sent to a server."]],
    ["Managing cookies", ["You can clear or block cookies in your browser settings. Blocking essential cookies may stop the store from working."]],
  ] },
];
export const getPolicy = slug => policies.find(p => p.slug === slug);
