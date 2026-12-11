"use client";
/* Puts the backend catalogue (fetched by the root layout) into the shop's data objects
   before any other component renders. Without data the demo catalogue is used. */
import { applyCatalog } from "@/lib/data/live";

export default function LiveData({ data, children }) {
  applyCatalog(data); // idempotent: skips if this snapshot is already applied
  return children;
}
