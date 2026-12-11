/* Bloom petal mark (same shape as the storefront logo). Colours follow the brand variables. */
export function BloomMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="8.5" r="6" fill="var(--store-brand)" />
      <circle cx="23.5" cy="14" r="6" fill="var(--store-brand-2)" opacity=".95" />
      <circle cx="20.6" cy="22.8" r="6" fill="var(--store-brand-3)" opacity=".95" />
      <circle cx="11.4" cy="22.8" r="6" fill="var(--store-brand-3)" opacity=".9" />
      <circle cx="8.5" cy="14" r="6" fill="var(--store-brand)" opacity=".9" />
      <circle cx="16" cy="16" r="3.6" fill="var(--surface)" />
    </svg>
  );
}
