/* API docs (Swagger): the spec is built from the live routes and stays in step with them. Test IDs DOC-01… match QA-REPORT.md. */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

const app = createApp();
type Op = { security?: unknown[]; "x-permission"?: string; description?: string; requestBody?: any; responses: Record<string, unknown> };

describe("API docs", () => {
  it("DOC-01 serves Swagger UI and the OpenAPI spec", async () => {
    const ui = await request(app).get("/api/docs/");
    expect(ui.status).toBe(200);
    expect(ui.text).toContain("swagger-ui");
    const spec = await request(app).get("/api/openapi.json");
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe("3.1.0");
  });

  it("DOC-02 lists every mounted endpoint with clean OpenAPI paths", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    const paths = Object.keys(body.paths);
    expect(paths.length).toBeGreaterThan(150);
    for (const p of paths) expect(p).toMatch(/^\/api\/[\w\-/{}]+$/); // no regexp leftovers, ":id" became "{id}"
    for (const p of ["/api/auth/login", "/api/store/bootstrap", "/api/store/orders", "/api/store/account/login", "/api/admin/orders/{id}", "/api/admin/products"])
      expect(paths).toContain(p);
  });

  it("DOC-03 every admin endpoint needs the staff token and states its access rule", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    for (const [path, ops] of Object.entries<Record<string, Op>>(body.paths)) {
      if (!path.startsWith("/api/admin/")) continue;
      for (const [m, op] of Object.entries(ops)) {
        expect(op.security, `${m} ${path}`).toEqual([{ staffBearer: [] }]);
        expect(op.responses["401"], `${m} ${path}`).toBeTruthy();
        expect(op["x-permission"] || op.description, `${m} ${path} has no access rule`).toBeTruthy();
      }
    }
  });

  it("DOC-04 documented permissions are the ones the server enforces", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    expect(body.paths["/api/admin/orders"].get["x-permission"]).toBe("orders:view");
    expect(body.paths["/api/admin/coupons"].post["x-permission"]).toBe("marketing:manage");
  });

  it("DOC-05 request bodies match the validation rules", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    const signup = body.paths["/api/store/account/signup"].post.requestBody.content["application/json"].schema;
    expect(signup.required).toEqual(expect.arrayContaining(["name", "email", "password"]));
    expect(signup.properties.password.minLength).toBe(8);
    const coupon = body.paths["/api/admin/coupons"].post.requestBody.content["application/json"].schema; // from the CRUD helper
    expect(coupon.properties.type.enum).toEqual(["pct", "flat", "ship"]);
    const patch = body.paths["/api/admin/coupons/{id}"].patch.requestBody.content["application/json"].schema;
    expect(patch.required ?? []).toHaveLength(0); // updates are partial
    expect(body.paths["/api/admin/uploads"].post.requestBody.content["multipart/form-data"]).toBeTruthy();
  });

  it("DOC-06 customer account endpoints show the session cookie only where it is needed", async () => {
    const { body } = await request(app).get("/api/openapi.json");
    expect(body.paths["/api/store/account/login"].post.security).toEqual([]);
    expect(body.paths["/api/store/account/addresses"].get.security).toEqual([{ customerCookie: [] }]);
  });

  it("DOC-07 docs are off in production unless API_DOCS=on", async () => {
    const env = { ...process.env };
    try {
      process.env.NODE_ENV = "production"; delete process.env.API_DOCS;
      expect((await request(createApp()).get("/api/openapi.json")).status).toBe(404);
      process.env.API_DOCS = "on";
      expect((await request(createApp()).get("/api/openapi.json")).status).toBe(200);
    } finally { process.env = env; }
  });
});
