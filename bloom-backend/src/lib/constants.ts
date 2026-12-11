/* Allowed values for status fields (SQLite has no enums) and the permission catalogue. */

export const ORDER_FLOW = [
  "placed", "payment_verified", "confirmed", "inventory_reserved", "picking", "packing",
  "ready_to_ship", "shipped", "in_transit", "out_for_delivery", "delivered", "payment_reconciled",
] as const;
export const ORDER_TERMINAL = ["cancelled", "failed", "returned"] as const;
export type OrderStatus = (typeof ORDER_FLOW)[number] | (typeof ORDER_TERMINAL)[number];
export const ORDER_LABELS: Record<string, string> = {
  placed: "Order placed", payment_verified: "Payment verified", confirmed: "Confirmed", inventory_reserved: "Inventory reserved",
  picking: "Picking", packing: "Packing", ready_to_ship: "Ready to ship", shipped: "Shipped", in_transit: "In transit",
  out_for_delivery: "Out for delivery", delivered: "Delivered", payment_reconciled: "Payment reconciled",
  cancelled: "Cancelled", failed: "Failed", returned: "Returned",
};

export const RETURN_FLOW: Record<string, string[]> = {
  requested: ["approved", "rejected"],
  approved: ["pickup_scheduled"],
  pickup_scheduled: ["picked_up"],
  picked_up: ["received"],
  received: ["qc_passed", "qc_failed"],
  qc_passed: ["refunded", "replacement_shipped"],
  qc_failed: ["closed"],
  refunded: ["closed"],
  replacement_shipped: ["closed"],
  rejected: [],
  closed: [],
};

export const SHIPMENT_FLOW = ["created", "pickup_scheduled", "picked_up", "in_transit", "out_for_delivery", "delivered"] as const;
export const PAYMENT_METHODS = ["card", "upi", "net", "wallet", "cod"] as const;

/* Every permission is "<module>:view" or "<module>:manage". "*" grants everything. */
export const MODULES = [
  ["dashboard", "Dashboard"], ["storefront", "Storefront"], ["products", "Products"], ["catalog", "Categories & brands"],
  ["inventory", "Inventory"], ["orders", "Orders"], ["shipping", "Shipping"], ["payments", "Payments & finance"],
  ["returns", "Returns & refunds"], ["customers", "Customers"], ["marketing", "Marketing"], ["reports", "Reports"],
  ["suppliers", "Suppliers"], ["vendors", "Vendors"], ["staff", "Staff & permissions"], ["support", "Support"],
  ["integrations", "Integrations"], ["settings", "Settings"],
] as const;
export const PERMISSIONS = MODULES.flatMap(([m]) => [`${m}:view`, `${m}:manage`]);

/* GST state codes: the first two digits of a GSTIN say which state the business is registered in. */
export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana",
  "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland",
  "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand",
  "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry",
  "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh",
};
/* state names compared loosely: "Jammu & Kashmir" = "jammu and kashmir" */
export const sameState = (a?: string | null, b?: string | null) => {
  const n = (s?: string | null) => (s ?? "").toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
  return !!a && !!b && n(a) === n(b);
};
