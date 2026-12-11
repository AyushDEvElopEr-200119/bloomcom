import { useCallback } from "react";
import { useAppDispatch, useAppSelector, store } from "./store";
import { pushToast } from "./toastSlice";
import { can } from "./authSlice";
import { errorOf, useSendMutation, qs, type Params } from "./api";

export const useMe = () => useAppSelector(s => s.auth.user);
export const useCan = () => { const u = useMe(); return useCallback((p?: string) => can(u, p), [u]); };

export function useToast() {
  const d = useAppDispatch();
  return {
    success: (title: string, body?: string) => d(pushToast({ tone: "success", title, body })),
    error: (title: string, body?: string) => d(pushToast({ tone: "error", title, body })),
    info: (title: string, body?: string) => d(pushToast({ tone: "info", title, body })),
  };
}

/* Run a write, toast the outcome, return the result (or undefined on failure). */
export function useAction() {
  const [send, state] = useSendMutation();
  const toast = useToast();
  const run = useCallback(async (args: Parameters<typeof send>[0], ok?: string | ((r: any) => string)) => {
    try {
      const r = await send(args).unwrap();
      if (ok) toast.success(typeof ok === "function" ? ok(r) : ok);
      if (r?.notice) toast.info("Demo notice", r.notice);
      return r ?? {};
    } catch (e) { const { message } = errorOf(e); toast.error("Couldn't save", message); return undefined; }
  }, [send]); // eslint-disable-line react-hooks/exhaustive-deps
  return [run, state] as const;
}

/* Authenticated file download (CSV exports, etc.) */
export async function download(path: string, params?: Params, filename = "export.csv") {
  const token = store.getState().auth.token;
  const r = await fetch(`/api/admin${path}${qs(params)}`, { headers: token ? { authorization: `Bearer ${token}` } : {}, credentials: "include" });
  if (!r.ok) throw new Error("Download failed");
  const blob = await r.blob(); const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function uploadImage(file: File): Promise<string> {
  const token = store.getState().auth.token; const fd = new FormData(); fd.append("file", file);
  const r = await fetch("/api/admin/uploads", { method: "POST", body: fd, headers: token ? { authorization: `Bearer ${token}` } : {}, credentials: "include" });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || "Upload failed");
  return j.url;
}
