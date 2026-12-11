import Link from "next/link";

const u = (id, w = 600) => `https://images.unsplash.com/${id}?w=${w}&q=75&auto=format&fit=crop`;

/* Chapter opener: title that fills with colour as it scrolls in, a fanned trio of photos and quick links. */
export default function Interlude({ id, title, sub, imgs = [], links = [] }) {
  return (
    <section className={`interlude wrap ${imgs.length ? "has-imgs" : ""}`} id={`ch-${id}`}>
      <div className="il-copy">
        <h2 className="il-title" data-text={title}>{title}</h2>
        {sub && <p className="il-sub">{sub}</p>}
        {links.length > 0 && (
          <div className="il-links">{links.map(([label, href]) => <Link key={label} href={href}>{label}<span aria-hidden>↗</span></Link>)}</div>
        )}
      </div>
      {imgs.length > 0 && (
        <div className="il-stack" aria-hidden>
          {imgs.slice(0, 3).map((im, i) => (
            <figure key={im.id} className={`il-ph p${i}`}>
              <img src={u(im.id)} alt="" loading="lazy" />
              {im.tag && <figcaption>{im.tag}</figcaption>}
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}

/* Small hand-off link that points to the next section. */
export function NextUp({ href, children }) {
  return (
    <div className="wrap next-up">
      <Link href={href} className="next-link"><span>Next</span>{children}<i aria-hidden>↓</i></Link>
    </div>
  );
}
