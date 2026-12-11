/* JSON columns are stored as text (SQLite). */
export const jp = <T = unknown>(s: string | null | undefined, fallback: T): T => { if (!s) return fallback; try { return JSON.parse(s) as T; } catch { return fallback; } };
export const js = (v: unknown) => JSON.stringify(v ?? null);
