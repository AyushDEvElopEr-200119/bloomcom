import type { ReactNode } from "react";
import { clsx } from "@/components/ui";
import { dateTime } from "@/lib/format";
export function Timeline({ items }: { items: { at: string | Date; title: ReactNode; body?: ReactNode; actor?: string; tone?: "brand" | "muted" | "red" }[] }) {
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {items.map((e, i) => (
        <li key={i} className="relative">
          <span className={clsx("absolute -left-[26px] top-1 size-3 rounded-full ring-4 ring-surface", e.tone === "red" ? "bg-red-500" : e.tone === "muted" ? "bg-line" : "bg-brand")} />
          <p className="text-sm font-semibold">{e.title}</p>
          {e.body && <p className="text-[13px] text-muted">{e.body}</p>}
          <p className="mt-0.5 text-xs text-muted">{dateTime(e.at)}{e.actor ? ` · ${e.actor}` : ""}</p>
        </li>
      ))}
    </ol>
  );
}
