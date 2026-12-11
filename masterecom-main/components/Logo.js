/* Bloom mark: five overlapping petals in the brand gradient. Colours come from the CSS tokens. */
export function BloomMark({ size = 48, className = "" }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 50 50" aria-hidden>
      {[0, 1, 2, 3, 4].map(k => (
        <circle key={k} cx="25" cy="14" r="10.5" transform={`rotate(${k * 72} 25 25)`}
          style={{ fill: k % 2 ? "var(--brand-2)" : "var(--brand-1)", mixBlendMode: "multiply", opacity: .92 }} />
      ))}
      <circle cx="25" cy="25" r="5.5" style={{ fill: "var(--brand-mid)" }} />
    </svg>
  );
}
export default function Logo({ size = 48, word = true }) {
  return (
    <span className="bloom-logo" aria-label="Bloom" style={{ display: "inline-flex", alignItems: "center", gap: size * .22 }}>
      <BloomMark size={size} />
      {word && <b style={{ fontSize: size * .78, fontWeight: 700, letterSpacing: "-.03em", lineHeight: 1 }}>bloom</b>}
    </span>
  );
}
