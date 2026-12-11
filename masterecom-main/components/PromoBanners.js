/* "Homepage promo" banners from Supervision › Storefront › Banners. Nothing renders when there are none. */
import Link from "next/link";

export default function PromoBanners({ banners = [] }) {
  if (!banners.length) return null;
  return (
    <section className="wrap promo-banners" aria-label="Offers">
      {banners.slice(0, 4).map(b => {
        const body = (<>
          <img src={b.image} alt="" loading="lazy" />
          <div className="pb-txt"><h3>{b.title}</h3>{b.subtitle && <p>{b.subtitle}</p>}{b.link && <span className="pb-cta">Shop now →</span>}</div>
        </>);
        return b.link ? <Link key={b.id} href={b.link} className="pb-card">{body}</Link> : <div key={b.id} className="pb-card">{body}</div>;
      })}
    </section>
  );
}
