import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import type { RootState } from "./store";
import { signedOut, tokenRefreshed, type User } from "./authSlice";

const raw = fetchBaseQuery({
  baseUrl: "/api",
  credentials: "include",
  prepareHeaders: (h, { getState }) => { const t = (getState() as RootState).auth.token; if (t) h.set("authorization", `Bearer ${t}`); return h; },
});

/* On 401, try the refresh cookie once (shared between concurrent requests), then retry. */
let refreshing: Promise<boolean> | null = null;
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  let res = await raw(args, api, extra);
  const url = typeof args === "string" ? args : args.url;
  if (res.error?.status === 401 && !url.startsWith("/auth/")) {
    refreshing ??= (async () => {
      const r = await raw({ url: "/auth/refresh", method: "POST" }, api, extra);
      if (r.data) { api.dispatch(tokenRefreshed(r.data as { accessToken: string; user: User })); return true; }
      api.dispatch(signedOut()); return false;
    })().finally(() => setTimeout(() => (refreshing = null), 0));
    if (await refreshing) res = await raw(args, api, extra);
  }
  return res;
};

export type Params = Record<string, string | number | boolean | undefined | null>;
const qs = (p?: Params) => { if (!p) return ""; const s = new URLSearchParams(); for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== "") s.set(k, String(v)); const out = s.toString(); return out ? `?${out}` : ""; };

/* Generic endpoints: every admin screen reads with useGetQuery and writes with useSendMutation.
   Any write invalidates cached reads, so lists, detail pages and the dashboard stay in sync. */
export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Data"],
  endpoints: b => ({
    get: b.query<any, { path: string; params?: Params }>({ query: ({ path, params }) => `/admin${path}${qs(params)}`, providesTags: ["Data"] }),
    send: b.mutation<any, { path: string; method?: "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown }>({ query: ({ path, method = "POST", body }) => ({ url: `/admin${path}`, method, body }), invalidatesTags: ["Data"] }),
    login: b.mutation<any, { email: string; password: string }>({ query: body => ({ url: "/auth/login", method: "POST", body }) }),
    twoFactor: b.mutation<any, { challenge: string; code: string }>({ query: body => ({ url: "/auth/2fa", method: "POST", body }) }),
    refresh: b.mutation<any, void>({ query: () => ({ url: "/auth/refresh", method: "POST" }) }),
    logout: b.mutation<any, void>({ query: () => ({ url: "/auth/logout", method: "POST" }) }),
    changePassword: b.mutation<any, { current: string; next: string }>({ query: body => ({ url: "/auth/password", method: "POST", body }) }),
  }),
});
export const { useGetQuery, useSendMutation, useLoginMutation, useTwoFactorMutation, useRefreshMutation, useLogoutMutation, useChangePasswordMutation } = api;
export { qs };

/* Reads the API's error shape: { error, details: [{ path, message }] } */
export function errorOf(e: unknown): { message: string; fields: Record<string, string> } {
  const err = e as { status?: number | string; data?: { error?: string; details?: { path: string; message: string }[] } } | undefined;
  if (!err) return { message: "", fields: {} };
  if (err.status === "FETCH_ERROR") return { message: "Can't reach the Bloom API. Is bloom-backend running on port 4000?", fields: {} };
  const fields: Record<string, string> = {};
  for (const d of err.data?.details ?? []) if (d.path) fields[d.path] = d.message;
  const first = err.data?.details?.[0];
  return { message: err.data?.error === "Validation failed" && first ? `${first.path ? first.path + ": " : ""}${first.message}` : err.data?.error ?? "Something went wrong", fields };
}
