/* OpenAPI (Swagger) description of this API, built from the live Express routes, so every endpoint is always listed.
   - paths and methods: read from the mounted routers
   - permissions: read from each route's can("module:view|manage") guard
   - request bodies: the CRUD helper's zod schema, plus the named schemas in BODIES below (auth, checkout, customer account).
     Other endpoints still validate their input; their rules come back in the 422 response's `details`. */
import type { Express } from "express";
import { z, type ZodType } from "zod";
import { bodies as staffAuth } from "../modules/auth/routes.js";
import { bodies as account } from "../modules/store/account.js";
import { cartSchema, orderSchema } from "../modules/store/routes.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const BODIES: Record<string, ZodType> = {
  "POST /api/auth/login": staffAuth.login,
  "POST /api/auth/2fa": staffAuth.twoFactor,
  "POST /api/auth/password": staffAuth.password,
  "POST /api/store/quote": cartSchema,
  "POST /api/store/orders": orderSchema,
  "POST /api/store/account/signup": account.signup,
  "POST /api/store/account/verify": account.verify,
  "POST /api/store/account/login": account.login,
  "POST /api/store/account/forgot": account.forgot,
  "POST /api/store/account/reset": account.reset,
  "PATCH /api/store/account/me": account.profile,
  "POST /api/store/account/password": account.password,
  "POST /api/store/account/addresses": account.address,
  "PUT /api/store/account/addresses/{id}": account.address,
};

// endpoints whose rules aren't visible from the route guard
const NOTES: Record<string, string> = {
  "GET /api/admin/settings/{key}": "Permission depends on the section: `<module>:view` for that settings section.",
  "PUT /api/admin/settings/{key}": "Permission depends on the section: `<module>:manage` for that settings section. Only keys that already exist in the section are saved.",
  "POST /api/admin/uploads": "Any signed-in staff member. Images only (JPEG, PNG, WebP, GIF); the file content is checked, not just its name.",
  "GET /api/admin/notifications": "Any signed-in staff member. One shared notification feed for the whole team.",
  "POST /api/admin/notifications/read": "Any signed-in staff member. Marks the given `ids` (or all, if none are given) as read for the whole team.",
  "POST /api/admin/staff/me/2fa/setup": "Any signed-in staff member, for their own account. Refused while 2FA is already on.",
  "POST /api/admin/staff/me/2fa/enable": "Any signed-in staff member, for their own account: confirms setup with a 6-digit code.",
  "POST /api/admin/staff/me/2fa/disable": "Any signed-in staff member, for their own account; needs a current 6-digit code.",
  "GET /api/admin/search": "Any signed-in staff member; results are limited to modules they can view.",
};
const MULTIPART = new Set(["POST /api/admin/uploads"]);

// customer-account endpoints that work without the customer session cookie
const PUBLIC_ACCOUNT = new Set(["signup", "verify", "login", "logout", "forgot", "reset", "me"]);

// tidy for readers: an email field shows a readable example instead of a sample built from zod's long email regex
const tidy = (n: any): any => {
  if (Array.isArray(n)) return n.map(tidy);
  if (!n || typeof n !== "object") return n;
  const o: any = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, tidy(v)]));
  if (o.format === "email") { delete o.pattern; o.example ??= "name@example.com"; }
  if (o.maximum === Number.MAX_SAFE_INTEGER) delete o.maximum;
  return o;
};
const jsonSchema = (s: ZodType) => {
  try { const j: any = tidy(z.toJSONSchema(s, { io: "input", unrepresentable: "any" })); delete j.$schema; return j; }
  catch { return { type: "object" }; }
};

type Op = { method: string; path: string; perm?: string; schema?: ZodType; list?: boolean };

/* Express 4 keeps a mounted router's path only as a regexp; turn it back into "/a/:b". */
function mountPath(layer: any): string {
  if (layer.regexp?.fast_slash) return "";
  let i = 0;
  return String(layer.regexp.source)
    .replace(/^\^/, "").replace(/\\\/\?\(\?=\\\/\|\$\)$/, "").replace(/\(\?=\\\/\|\$\)$/, "")
    .replace(/\(\?:\(\[\^\\\/\]\+\?\)\)/g, () => `:${layer.keys?.[i++]?.name ?? "param"}`)
    .replace(/\\\//g, "/").replace(/\/$/, "");
}

function walk(stack: any[], prefix: string, inherited: string | undefined, out: Op[]) {
  let perm = inherited;
  for (const layer of stack) {
    if (layer.route) {
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const own = layer.route.stack.map((l: any) => l.handle?.perm).find(Boolean) ?? perm;
      for (const p of paths) {
        if (typeof p !== "string") continue;
        for (const m of Object.keys(layer.route.methods)) {
          const op: Op = { method: m.toUpperCase(), path: (prefix + (p === "/" ? "" : p)) || "/", perm: own };
          const crud = (stack as any).__crudSchema as ZodType | undefined;
          if (crud && p === "/" && m === "post") op.schema = crud;
          if (crud && p === "/:id" && m === "patch") op.schema = (crud as any).partial();
          if (crud && p === "/" && m === "get") op.list = true;
          out.push(op);
        }
      }
    } else if (layer.handle?.stack) {
      (layer.handle.stack as any).__crudSchema = layer.handle.__crudSchema;
      walk(layer.handle.stack, prefix + mountPath(layer), perm, out);
    } else if (layer.handle?.perm) {
      perm = layer.handle.perm; // router-wide guard: r.use(can(...))
    }
  }
}

const words = (s: string) => s.replace(/[-_]/g, " ");
function summary(method: string, path: string, list: boolean) {
  const segs = path.split("/").filter(Boolean);
  const last = segs[segs.length - 1] ?? "";
  const isParam = last.startsWith("{");
  const thing = words(isParam ? segs[segs.length - 2] ?? "" : last);
  if (method === "GET") return list || !isParam ? `List / read ${thing}` : `Get one from ${thing}`;
  if (method === "DELETE") return `Delete from ${thing}`;
  if (method === "PATCH" || method === "PUT") return isParam ? `Update one in ${thing}` : `Update ${thing}`;
  return isParam ? `Create in ${thing}` : `${words(last)}`;
}

function tagOf(path: string) {
  const s = path.split("/").filter(Boolean); // ["api", area, x, ...]
  if (s[1] === "admin") return `Admin · ${words(s[2] ?? "")}`;
  if (s[1] === "store") return s[2] === "account" ? "Store · customer account" : `Store · ${words(s[2] ?? "general")}`;
  if (s[1] === "auth") return "Staff sign-in";
  return "System";
}

export function buildOpenApi(app: Express, serverUrl = "/") {
  const ops: Op[] = [];
  walk((app as any)._router.stack, "", undefined, ops);
  const paths: Record<string, any> = {};
  for (const o of ops) {
    if (!o.path.startsWith("/api/") || o.path === "/api/openapi.json") continue; // the spec doesn't list itself
    const path = o.path.replace(/:(\w+)/g, "{$1}");
    const key = `${o.method} ${path}`;
    const body = o.schema ?? BODIES[key];
    const params = [...path.matchAll(/\{(\w+)\}/g)].map(m => ({ name: m[1], in: "path", required: true, schema: { type: m[1] === "id" ? "integer" : "string" } }));
    if (o.list) params.push(
      { name: "page", in: "query", required: false, schema: { type: "integer", minimum: 1 } } as any,
      { name: "pageSize", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 200 } } as any,
      { name: "q", in: "query", required: false, schema: { type: "string" } } as any,
      { name: "sort", in: "query", required: false, schema: { type: "string" } } as any,
      { name: "dir", in: "query", required: false, schema: { type: "string", enum: ["asc", "desc"] } } as any,
    );
    const admin = path.startsWith("/api/admin/");
    const staffSession = admin || (path.startsWith("/api/auth/") && !/\/(login|2fa|refresh|logout)$/.test(path));
    const acct = path.match(/^\/api\/store\/account\/([^/]+)/);
    const customerSession = !!acct && !PUBLIC_ACCOUNT.has(acct[1]);
    const responses: Record<string, any> = { 200: { description: "Success (201 when something is created)" } };
    if (body || ["POST", "PATCH", "PUT"].includes(o.method)) responses[422] = { description: "Validation failed: `details` lists each field and its message", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
    if (staffSession || customerSession) responses[401] = { description: "Not signed in, or the session expired", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
    if (o.perm) responses[403] = { description: `Needs permission ${o.perm}`, content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
    if (params.some(p => p.in === "path")) responses[404] = { description: "Not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
    (paths[path] ??= {})[o.method.toLowerCase()] = {
      tags: [tagOf(path)],
      summary: summary(o.method, path, !!o.list),
      description: NOTES[key] ?? (o.perm ? `Requires permission **${o.perm}** ("manage" includes "view").` : undefined),
      "x-permission": o.perm,
      parameters: params.length ? params : undefined,
      requestBody: MULTIPART.has(key) ? { required: true, content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "string", format: "binary" } }, required: ["file"] } } } }
        : body ? { required: true, content: { "application/json": { schema: jsonSchema(body) } } }
        : ["POST", "PATCH", "PUT"].includes(o.method) ? { required: false, content: { "application/json": { schema: { type: "object", additionalProperties: true } } } } : undefined,
      security: staffSession ? [{ staffBearer: [] }] : customerSession ? [{ customerCookie: [] }] : [],
      responses,
    };
  }
  const sorted = Object.fromEntries(Object.entries(paths).sort(([a], [b]) => a.localeCompare(b)));
  const tags = [...new Set(Object.values(sorted).flatMap((p: any) => Object.values(p).flatMap((x: any) => x.tags)))].sort((a, b) => {
    const rank = (t: string) => (t === "Staff sign-in" ? 0 : t.startsWith("Store") ? 1 : t.startsWith("Admin") ? 2 : 3);
    return rank(a) - rank(b) || a.localeCompare(b);
  }).map(name => ({ name }));
  return {
    openapi: "3.1.0",
    info: {
      title: "Bloom Commerce API",
      version: "0.1.0",
      description: [
        "Every endpoint of the store and admin API, generated from the running server.",
        "",
        "**Staff / admin** (`/api/admin/*`): call `POST /api/auth/login` — on this page the returned `accessToken` is applied automatically (or press **Authorize** and paste it). Tokens last 15 minutes; `POST /api/auth/refresh` issues a new one from the refresh cookie.",
        "",
        "**Customers** (`/api/store/account/*`): `POST /api/store/account/login` sets the `bloom_c` session cookie, which the browser then sends automatically.",
        "",
        "**Errors** are JSON: `{ \"error\": \"message\", \"details\": [{ \"path\", \"message\" }] }`.",
      ].join("\n"),
    },
    servers: [{ url: serverUrl }],
    tags,
    components: {
      securitySchemes: {
        staffBearer: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "accessToken from POST /api/auth/login" },
        customerCookie: { type: "apiKey", in: "cookie", name: "bloom_c", description: "Set by POST /api/store/account/login" },
      },
      schemas: {
        Error: { type: "object", properties: { error: { type: "string" }, details: { type: "array", items: { type: "object", properties: { path: { type: "string" }, message: { type: "string" } } } } }, required: ["error"] },
      },
    },
    paths: sorted,
  };
}
