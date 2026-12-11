/* Text mark for a brand (initials on a gradient), used until real brand logos are uploaded. */
export default function BrandMark({ b }) {
  return <span className="brand-mark" style={{ background: `linear-gradient(135deg,hsl(${b.hue} 70% 58%),hsl(${b.hue + 30} 80% 62%))` }}>{b.name.split(/\s+/).map(w => w[0]).join("").slice(0, 2)}</span>;
}
