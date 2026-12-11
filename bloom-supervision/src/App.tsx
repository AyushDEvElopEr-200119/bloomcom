import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useCan, useMe } from "@/app/hooks";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton, Spinner } from "@/components/ui";
import { Forbidden, NotFound } from "@/pages/misc";
import Login from "@/pages/Login";

/* lazy-load a named export */
const L = <M extends Record<string, any>>(load: () => Promise<M>, name: keyof M & string) => lazy(() => load().then(m => ({ default: m[name] as ComponentType<any> })));
const orders = () => import("@/pages/orders/OrdersList"), detail = () => import("@/pages/orders/OrderDetail"), ful = () => import("@/pages/orders/Fulfilment"), print = () => import("@/pages/orders/Print");
const returns = () => import("@/pages/Returns"), products = () => import("@/pages/products/Products"), form = () => import("@/pages/products/ProductForm");
const catalog = () => import("@/pages/Catalog"), inv = () => import("@/pages/Inventory"), res = () => import("@/pages/resources"), cust = () => import("@/pages/Customers");
const fin = () => import("@/pages/Finance"), biz = () => import("@/pages/Business"), admin = () => import("@/pages/Admin"), settings = () => import("@/pages/Settings");

const Dashboard = L(() => import("@/pages/Dashboard"), "default");
const OrdersList = L(orders, "default"), OrderDetail = L(detail, "default");
const FulfilmentBoard = L(ful, "FulfilmentBoard"), Picking = L(ful, "Picking"), Packing = L(ful, "Packing");
const InvoicePrint = L(print, "InvoicePrint"), LabelPrint = L(print, "LabelPrint"), PicklistPrint = L(print, "PicklistPrint");
const ReturnsList = L(returns, "ReturnsList"), ReturnDetail = L(returns, "ReturnDetail"), ReturnAnalytics = L(returns, "ReturnAnalytics");
const ProductsList = L(products, "ProductsList"), ProductImport = L(products, "ProductImport"), Reviews = L(products, "Reviews"), ProductForm = L(form, "default");
const Categories = L(catalog, "Categories");
const Stock = L(inv, "Stock"), Movements = L(inv, "Movements"), PurchaseOrders = L(inv, "PurchaseOrders"), PurchaseOrderForm = L(inv, "PurchaseOrderForm"), PurchaseOrderDetail = L(inv, "PurchaseOrderDetail"), Receipts = L(inv, "Receipts");
const CustomersList = L(cust, "CustomersList"), CustomerDetail = L(cust, "CustomerDetail"), Segments = L(cust, "Segments"), Tickets = L(cust, "Tickets"), TicketDetail = L(cust, "TicketDetail");
const Shipments = L(fin, "Shipments"), ShipmentDetail = L(fin, "ShipmentDetail"), Transactions = L(fin, "Transactions"), Refunds = L(fin, "Refunds"), Cod = L(fin, "Cod"), Invoices = L(fin, "Invoices"), CreditNotes = L(fin, "CreditNotes"), Settlements = L(fin, "Settlements"), Tax = L(fin, "Tax");
const Loyalty = L(biz, "Loyalty"), AbandonedCarts = L(biz, "AbandonedCarts"), Report = L(biz, "Report"), SupplierDetail = L(biz, "SupplierDetail"), SupplierPayments = L(biz, "SupplierPayments"), VendorDetail = L(biz, "VendorDetail"), VendorSettlements = L(biz, "VendorSettlements");
const StaffList = L(admin, "StaffList"), Roles = L(admin, "Roles"), ActivityLog = L(admin, "ActivityLog"), Logins = L(admin, "Logins"), Account = L(admin, "Account"), Integrations = L(admin, "Integrations"), ApiKeys = L(admin, "ApiKeys"), Notifications = L(admin, "Notifications");
const SettingsPage = L(settings, "SettingsPage"), Homepage = L(settings, "Homepage");
const CampaignsPage = L(res, "CampaignsPage");
/* config-driven resource screens */
// key={cfg}: a fresh list per screen, so moving between two list screens never shows the previous screen's rows
// (or its hidden-column choice) under the new screen's columns
const Res = lazy(() => res().then(m => ({ default: ({ cfg }: { cfg: keyof typeof m }) => <m.Page key={cfg} cfg={m[cfg] as any} /> })));

function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe(); const loc = useLocation();
  if (!me) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <>{children}</>;
}
/* permission guard for a route: shows "no access" rather than hiding the URL */
const P = ({ perm, children }: { perm: string; children: ReactNode }) => (useCan()(perm) ? <>{children}</> : <Forbidden />);
const Loading = () => <div className="space-y-4"><Skeleton className="h-9 w-64" /><Skeleton className="h-72" /></div>;

export default function App() {
  const me = useMe();
  return (
    <Suspense fallback={<div className="grid h-full place-items-center"><Spinner /></div>}>
      <Routes>
        <Route path="/login" element={me ? <Navigate to="/" replace /> : <Login />} />
        {/* printable documents, outside the shell */}
        <Route path="/print/invoice/:id" element={<RequireAuth><P perm="orders:view"><InvoicePrint /></P></RequireAuth>} />
        <Route path="/print/label/:id" element={<RequireAuth><P perm="orders:view"><LabelPrint /></P></RequireAuth>} />
        <Route path="/print/picklist" element={<RequireAuth><P perm="orders:view"><PicklistPrint /></P></RequireAuth>} />

        <Route element={<RequireAuth><AppShell /></RequireAuth>}>
          {routes().map(([path, perm, el]) => <Route key={path} path={path} element={<Suspense fallback={<Loading />}><P perm={perm}>{el}</P></Suspense>} />)}
          <Route path="/account" element={<Suspense fallback={<Loading />}><Account /></Suspense>} />
          <Route path="/notifications" element={<Suspense fallback={<Loading />}><Notifications /></Suspense>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function routes(): [string, string, ReactNode][] {
  return [
    ["/", "dashboard:view", <Dashboard />],
    ["/orders", "orders:view", <OrdersList />], ["/orders/:id", "orders:view", <OrderDetail />],
    ["/fulfilment", "orders:view", <FulfilmentBoard />], ["/fulfilment/picking", "orders:view", <Picking />], ["/fulfilment/packing", "orders:view", <Packing />],
    ["/returns", "returns:view", <ReturnsList />], ["/returns/analytics", "returns:view", <ReturnAnalytics />], ["/returns/:id", "returns:view", <ReturnDetail />],
    ["/products", "products:view", <ProductsList />], ["/products/new", "products:manage", <ProductForm />], ["/products/import", "products:manage", <ProductImport />], ["/products/reviews", "products:view", <Reviews />], ["/products/:id", "products:view", <ProductForm />],
    ["/catalog/categories", "catalog:view", <Categories />], ["/catalog/brands", "catalog:view", <Res cfg="brandsCfg" />],
    ["/inventory", "inventory:view", <Stock />], ["/inventory/low-stock", "inventory:view", <Stock low />], ["/inventory/movements", "inventory:view", <Movements />], ["/inventory/warehouses", "inventory:view", <Res cfg="warehousesCfg" />],
    ["/inventory/purchase-orders", "inventory:view", <PurchaseOrders />], ["/inventory/purchase-orders/new", "inventory:manage", <PurchaseOrderForm />], ["/inventory/purchase-orders/:id", "inventory:view", <PurchaseOrderDetail />], ["/inventory/receipts", "inventory:view", <Receipts />],
    ["/shipping/shipments", "shipping:view", <Shipments />], ["/shipping/shipments/:id", "shipping:view", <ShipmentDetail />], ["/shipping/exceptions", "shipping:view", <Shipments mode="exceptions" />], ["/shipping/returns", "shipping:view", <Shipments mode="returns" />],
    ["/shipping/zones", "shipping:view", <Res cfg="zonesCfg" />], ["/shipping/methods", "shipping:view", <Res cfg="methodsCfg" />], ["/shipping/couriers", "shipping:view", <Res cfg="couriersCfg" />],
    ["/payments/transactions", "payments:view", <Transactions />], ["/payments/refunds", "payments:view", <Refunds />], ["/payments/cod", "payments:view", <Cod />], ["/payments/invoices", "payments:view", <Invoices />],
    ["/payments/credit-notes", "payments:view", <CreditNotes />], ["/payments/settlements", "payments:view", <Settlements />], ["/payments/tax", "payments:view", <Tax />],
    ["/customers", "customers:view", <CustomersList />], ["/customers/groups", "customers:view", <Res cfg="groupsCfg" />], ["/customers/segments", "customers:view", <Segments />], ["/customers/blocked", "customers:view", <CustomersList blocked />], ["/customers/:id", "customers:view", <CustomerDetail />],
    ["/support/tickets", "support:view", <Tickets />], ["/support/complaints", "support:view", <Tickets complaints />], ["/support/tickets/:id", "support:view", <TicketDetail />],
    ["/marketing/coupons", "marketing:view", <Res cfg="couponsCfg" />], ["/marketing/discounts", "marketing:view", <Res cfg="discountsCfg" />], ["/marketing/flash-sales", "marketing:view", <Res cfg="flashSalesCfg" />],
    ["/marketing/campaigns", "marketing:view", <CampaignsPage />], ["/marketing/loyalty", "marketing:view", <Loyalty />], ["/marketing/referrals", "marketing:view", <Res cfg="referralsCfg" />], ["/marketing/abandoned-carts", "marketing:view", <AbandonedCarts />],
    ["/storefront/branding", "storefront:view", <SettingsPage sectionKey="branding" />], ["/storefront/homepage", "storefront:view", <Homepage />], ["/storefront/banners", "storefront:view", <Res cfg="bannersCfg" />],
    ["/storefront/navigation", "storefront:view", <Res cfg="navCfg" />], ["/storefront/pages", "storefront:view", <Res cfg="pagesCfg" />], ["/storefront/theme", "storefront:view", <SettingsPage sectionKey="theme" />],
    ["/storefront/seo", "storefront:view", <SettingsPage sectionKey="seo" />], ["/storefront/domain", "storefront:view", <SettingsPage sectionKey="domain" />], ["/storefront/social", "storefront:view", <SettingsPage sectionKey="social" />],
    ["/reports/:kind", "reports:view", <Report />],
    ["/suppliers", "suppliers:view", <Res cfg="suppliersCfg" />], ["/suppliers/payments", "suppliers:view", <SupplierPayments />], ["/suppliers/:id", "suppliers:view", <SupplierDetail />],
    ["/vendors", "vendors:view", <Res cfg="vendorsCfg" />], ["/vendors/settlements", "vendors:view", <VendorSettlements />], ["/vendors/:id", "vendors:view", <VendorDetail />],
    ["/staff", "staff:view", <StaffList />], ["/staff/roles", "staff:view", <Roles />], ["/staff/activity", "staff:view", <ActivityLog />], ["/staff/logins", "staff:view", <Logins />],
    ["/integrations", "integrations:view", <Integrations />], ["/integrations/api-keys", "integrations:view", <ApiKeys />], ["/integrations/webhooks", "integrations:view", <Res cfg="webhooksCfg" />],
    ["/settings/:key", "settings:view", <SettingsPage />],
  ];
}
