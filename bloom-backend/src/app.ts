import "dotenv/config";
import express, { Router } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "node:path";
import { errorHandler } from "./middleware/error.js";
import { requireAuth } from "./middleware/auth.js";
import authRoutes from "./modules/auth/routes.js";
import staffRoutes from "./modules/staff/routes.js";
import orderRoutes from "./modules/orders/routes.js";
import { returns, refunds } from "./modules/returns/routes.js";
import { products, categories, brands, reviews } from "./modules/catalog/routes.js";
import { inventory, warehouses, suppliers, supplierPayments, purchaseOrders } from "./modules/inventory/routes.js";
import { customers, groups, segments, tickets } from "./modules/customers/routes.js";
import { zones, methods, couriers, shipments } from "./modules/shipping/routes.js";
import { payments } from "./modules/payments/routes.js";
import { coupons, discountRules, flashSales, campaigns, loyalty, referrals, abandoned } from "./modules/marketing/routes.js";
import { pages, banners, navItems, homeSections, vendors, settlements } from "./modules/storefront/routes.js";
import { settings, integrations, apiKeys, webhooks, notifications, search, uploads } from "./modules/system/routes.js";
import { dashboard, reports } from "./modules/reports/routes.js";
import storeRoutes from "./modules/store/routes.js";
import swaggerUi from "swagger-ui-express";
import { buildOpenApi } from "./lib/openapi.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", "loopback");
  const origins = (process.env.CORS_ORIGINS || "http://localhost:5173").split(",").map(s => s.trim());
  app.use(cors({ origin: origins, credentials: true }));
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());
  // basic security headers: no MIME sniffing, no framing, no referrer leaks
  app.use((_req, res, next) => { res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin" }); next(); });
  app.use("/uploads", express.static(path.resolve("uploads"), { maxAge: "7d", setHeaders: res => res.set("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox") }));

  app.get("/api/health", (_req, res) => res.json({ ok: true, service: "bloom-backend", time: new Date() }));
  app.use("/api/auth", authRoutes);
  app.use("/api/store", storeRoutes); // public storefront API (no staff login)

  const admin = Router();
  admin.use(requireAuth);
  const mount: [string, Router][] = [
    ["/dashboard", dashboard], ["/reports", reports], ["/search", search], ["/notifications", notifications], ["/uploads", uploads],
    ["/orders", orderRoutes], ["/returns", returns], ["/refunds", refunds],
    ["/products", products], ["/categories", categories], ["/brands", brands], ["/reviews", reviews],
    ["/inventory", inventory], ["/warehouses", warehouses], ["/suppliers", suppliers], ["/supplier-payments", supplierPayments], ["/purchase-orders", purchaseOrders],
    ["/customers", customers], ["/customer-groups", groups], ["/segments", segments], ["/tickets", tickets],
    ["/shipping-zones", zones], ["/shipping-methods", methods], ["/couriers", couriers], ["/shipments", shipments],
    ["/payments", payments],
    ["/coupons", coupons], ["/discount-rules", discountRules], ["/flash-sales", flashSales], ["/campaigns", campaigns], ["/loyalty", loyalty], ["/referrals", referrals], ["/abandoned-carts", abandoned],
    ["/pages", pages], ["/banners", banners], ["/nav-items", navItems], ["/home-sections", homeSections],
    ["/vendors", vendors], ["/vendor-settlements", settlements],
    ["/staff", staffRoutes], ["/settings", settings], ["/integrations", integrations], ["/api-keys", apiKeys], ["/webhooks", webhooks],
  ];
  for (const [p, r] of mount) admin.use(p, r);
  app.use("/api/admin", admin);

  // API docs (Swagger UI at /api/docs, raw spec at /api/openapi.json). On by default outside production;
  // in production only when API_DOCS=on, so a client's live store doesn't advertise its admin endpoints.
  if (process.env.NODE_ENV !== "production" || process.env.API_DOCS === "on") {
    let spec: ReturnType<typeof buildOpenApi> | undefined; // built on first request, once every route is mounted
    app.get("/api/openapi.json", (_req, res) => res.json((spec ??= buildOpenApi(app))));
    app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(undefined, {
      customSiteTitle: "Bloom API docs",
      swaggerOptions: {
        url: "/api/openapi.json", persistAuthorization: true, docExpansion: "none", filter: true, tryItOutEnabled: true,
        // after a successful staff sign-in on this page, use the returned token for the admin endpoints
        responseInterceptor: function (res: any) {
          try {
            const token = res?.body?.accessToken;
            if (token && /\/api\/auth\/(login|2fa|refresh)$/.test(new URL(res.url, location.href).pathname))
              (window as any).ui.authActions.authorize({ staffBearer: { name: "staffBearer", schema: { type: "http", scheme: "bearer" }, value: token } });
          } catch { /* leave authorisation to the Authorize button */ }
          return res;
        },
      },
    }));
  }

  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
  app.use(errorHandler);
  return app;
}
