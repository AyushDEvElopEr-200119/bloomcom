import { BarChart3, Boxes, CreditCard, FolderTree, Headset, LayoutDashboard, Megaphone, Package, Plug, RotateCcw, Settings, ShieldCheck, ShoppingBag, Store, Truck, Users, Warehouse, Handshake, type LucideIcon } from "lucide-react";

/* The single source of truth for the sidebar. Every item routes to a page in App.tsx;
   scripts/check-routes.mjs verifies that. `perm` hides items the signed-in role can't view. */
export type NavItem = { label: string; to: string; perm?: string };
export type NavSection = { label: string; icon: LucideIcon; perm?: string; to?: string; items?: NavItem[] };

export const NAV: NavSection[] = [
  { label: "Dashboard", icon: LayoutDashboard, to: "/", perm: "dashboard:view" },
  { label: "Orders", icon: ShoppingBag, perm: "orders:view", items: [
    { label: "All orders", to: "/orders" },
    { label: "Fulfilment board", to: "/fulfilment" },
    { label: "Picking", to: "/fulfilment/picking" },
    { label: "Packing", to: "/fulfilment/packing" },
  ] },
  { label: "Returns", icon: RotateCcw, perm: "returns:view", items: [
    { label: "Returns & exchanges", to: "/returns" },
    { label: "Return analytics", to: "/returns/analytics" },
  ] },
  { label: "Products", icon: Package, perm: "products:view", items: [
    { label: "All products", to: "/products" },
    { label: "Add product", to: "/products/new", perm: "products:manage" },
    { label: "Import & export", to: "/products/import" },
    { label: "Reviews", to: "/products/reviews" },
  ] },
  { label: "Catalogue", icon: FolderTree, perm: "catalog:view", items: [
    { label: "Categories", to: "/catalog/categories" },
    { label: "Brands", to: "/catalog/brands" },
  ] },
  { label: "Inventory", icon: Boxes, perm: "inventory:view", items: [
    { label: "Stock levels", to: "/inventory" },
    { label: "Low & out of stock", to: "/inventory/low-stock" },
    { label: "Stock history", to: "/inventory/movements" },
    { label: "Warehouses", to: "/inventory/warehouses" },
    { label: "Purchase orders", to: "/inventory/purchase-orders" },
    { label: "Goods received", to: "/inventory/receipts" },
  ] },
  { label: "Shipping", icon: Truck, perm: "shipping:view", items: [
    { label: "Shipments", to: "/shipping/shipments" },
    { label: "Delivery exceptions", to: "/shipping/exceptions" },
    { label: "Return shipments", to: "/shipping/returns" },
    { label: "Zones & rates", to: "/shipping/zones" },
    { label: "Delivery methods", to: "/shipping/methods" },
    { label: "Couriers", to: "/shipping/couriers" },
  ] },
  { label: "Payments", icon: CreditCard, perm: "payments:view", items: [
    { label: "Transactions", to: "/payments/transactions" },
    { label: "Refunds", to: "/payments/refunds" },
    { label: "Cash on delivery", to: "/payments/cod" },
    { label: "Invoices", to: "/payments/invoices" },
    { label: "Credit notes", to: "/payments/credit-notes" },
    { label: "Settlements", to: "/payments/settlements" },
    { label: "Tax (GST)", to: "/payments/tax" },
  ] },
  { label: "Customers", icon: Users, perm: "customers:view", items: [
    { label: "All customers", to: "/customers" },
    { label: "Groups", to: "/customers/groups" },
    { label: "Segments", to: "/customers/segments" },
    { label: "Blocked", to: "/customers/blocked" },
  ] },
  { label: "Support", icon: Headset, perm: "support:view", items: [
    { label: "Tickets", to: "/support/tickets" },
    { label: "Complaints", to: "/support/complaints" },
  ] },
  { label: "Marketing", icon: Megaphone, perm: "marketing:view", items: [
    { label: "Coupons", to: "/marketing/coupons" },
    { label: "Discount rules", to: "/marketing/discounts" },
    { label: "Flash sales", to: "/marketing/flash-sales" },
    { label: "Campaigns", to: "/marketing/campaigns" },
    { label: "Loyalty points", to: "/marketing/loyalty" },
    { label: "Referrals", to: "/marketing/referrals" },
    { label: "Abandoned carts", to: "/marketing/abandoned-carts" },
  ] },
  { label: "Storefront", icon: Store, perm: "storefront:view", items: [
    { label: "Branding", to: "/storefront/branding" },
    { label: "Homepage", to: "/storefront/homepage" },
    { label: "Banners", to: "/storefront/banners" },
    { label: "Navigation", to: "/storefront/navigation" },
    { label: "Pages", to: "/storefront/pages" },
    { label: "Theme", to: "/storefront/theme" },
    { label: "SEO", to: "/storefront/seo" },
    { label: "Domain", to: "/storefront/domain" },
    { label: "Social links", to: "/storefront/social" },
  ] },
  { label: "Reports", icon: BarChart3, perm: "reports:view", items: [
    { label: "Sales", to: "/reports/sales" },
    { label: "Revenue", to: "/reports/revenue" },
    { label: "Orders", to: "/reports/orders" },
    { label: "Products", to: "/reports/products" },
    { label: "Inventory", to: "/reports/inventory" },
    { label: "Customers", to: "/reports/customers" },
    { label: "Payments", to: "/reports/payments" },
    { label: "Tax", to: "/reports/tax" },
    { label: "Shipping", to: "/reports/shipping" },
    { label: "Returns", to: "/reports/returns" },
    { label: "Profit & loss", to: "/reports/profit-loss" },
  ] },
  { label: "Suppliers", icon: Warehouse, perm: "suppliers:view", items: [
    { label: "All suppliers", to: "/suppliers" },
    { label: "Supplier payments", to: "/suppliers/payments" },
  ] },
  { label: "Vendors", icon: Handshake, perm: "vendors:view", items: [
    { label: "All vendors", to: "/vendors" },
    { label: "Settlements", to: "/vendors/settlements" },
  ] },
  { label: "Staff", icon: ShieldCheck, perm: "staff:view", items: [
    { label: "Team members", to: "/staff" },
    { label: "Roles & permissions", to: "/staff/roles" },
    { label: "Activity log", to: "/staff/activity" },
    { label: "Sign-in history", to: "/staff/logins" },
  ] },
  { label: "Integrations", icon: Plug, perm: "integrations:view", items: [
    { label: "Apps & providers", to: "/integrations" },
    { label: "API keys", to: "/integrations/api-keys" },
    { label: "Webhooks", to: "/integrations/webhooks" },
  ] },
  { label: "Settings", icon: Settings, perm: "settings:view", items: [
    { label: "Store details", to: "/settings/general" },
    { label: "Checkout & payments", to: "/settings/checkout" },
    { label: "Orders & returns", to: "/settings/orders" },
    { label: "Tax", to: "/settings/tax" },
    { label: "Notifications", to: "/settings/notifications" },
    { label: "Security", to: "/settings/security" },
    { label: "Localisation", to: "/settings/localization" },
  ] },
];

export const ALL_NAV_PATHS = NAV.flatMap(s => (s.items ? s.items.map(i => i.to) : [s.to!]));
