/* Minimal CSV writer (RFC 4180 quoting). */
const cell = (v: unknown) => { const s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (rows: Record<string, unknown>[], cols?: string[]) => {
  const keys = cols ?? Object.keys(rows[0] ?? {});
  return [keys.join(","), ...rows.map(r => keys.map(k => cell(r[k])).join(","))].join("\n");
};
export const sendCsv = (res: import("express").Response, name: string, csv: string) => {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
  res.send(csv);
};
