"use client";
/* One product listing used by shop, category, subcategory, search, collections and brand pages.
   Filters (category, brand, price, rating, stock), sort, grid/list view and pagination. */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ProductCard from "./ProductCard";
import Icon from "./Icon";
import { Breadcrumbs, Drawer, Pagination, SkeletonGrid, usePaged, Eyebrow } from "./ui";
import { products, categories, brands, query, SORTS, trending, newArrivals, bestSellers } from "@/lib/services/catalog";

const PRESETS = { trending, new: newArrivals, best: bestSellers };
const MAXP = 60000;

export default function Listing({ eyebrow = "SHOP", title, sub, crumbs, preset, cat, subcat, brand, q = "", initialSort = "pop", initialCats = [], initialMax, children, empty }) {
  const base = useMemo(() => {
    let l = preset ? PRESETS[preset]() : products;
    if (cat) l = l.filter(p => p.catSlug === cat);
    if (subcat) l = l.filter(p => p.subSlug === subcat);
    if (brand) l = l.filter(p => p.brandSlug === brand);
    return l;
  }, [preset, cat, subcat, brand]);
  const [cats, setCats] = useState(initialCats);
  const [bs, setBs] = useState([]);
  const [max, setMax] = useState(initialMax || MAXP);
  const [minR, setMinR] = useState(0);
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState(initialSort);
  const [view, setView] = useState("grid");
  const [panel, setPanel] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => setCats(initialCats), [initialCats.join()]); // eslint-disable-line
  useEffect(() => setSort(initialSort), [initialSort]);
  useEffect(() => { setLoading(true); const t = setTimeout(() => setLoading(false), 450); return () => clearTimeout(t); }, [cats, bs, max, minR, inStock, sort, q, base]);

  const list = useMemo(() => query({ list: base, q, cats, brands: bs, max, minR, inStock, sort }), [base, q, cats, bs, max, minR, inStock, sort]);
  const pg = usePaged(list, 12, [cats.join(), bs.join(), max, minR, inStock, sort, q, base]);
  const toggle = (arr, set) => v => set(arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
  const active = cats.length + bs.length + (max < MAXP) + (minR > 0) + inStock;
  const reset = () => { setCats([]); setBs([]); setMax(MAXP); setMinR(0); setInStock(false); };
  const availBrands = brands.filter(b => base.some(p => p.brand === b.name));
  const availCats = categories.filter(c => base.some(p => p.cat === c.name));

  return (
    <main className="wrap shop-page">
      {crumbs && <Breadcrumbs items={crumbs} />}
      <div className="shop-top">
        <div><Eyebrow>{eyebrow}</Eyebrow><h1 className="mega sm">{title || (cats.length === 1 ? cats[0] : "All products")}</h1><p className="muted">{sub ? <>{sub} · </> : null}{list.length} products</p></div>
        <div className="shop-tools">
          <button className="btn btn-outline sm" onClick={() => setPanel(true)}><Icon name="filter" size={16} /> Filters {active > 0 && <span className="count-pill">{active}</span>}</button>
          <select value={sort} onChange={e => setSort(e.target.value)} className="sel" aria-label="Sort by">{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
          <div className="view-toggle"><button className={view === "grid" ? "on" : ""} onClick={() => setView("grid")} aria-label="Grid view"><Icon name="grid" size={16} /></button><button className={view === "list" ? "on" : ""} onClick={() => setView("list")} aria-label="List view"><Icon name="list" size={16} /></button><i className={view} /></div>
        </div>
      </div>
      {children}
      {active > 0 && <div className="chips-row">
        {cats.map(c => <button key={c} onClick={() => toggle(cats, setCats)(c)}>{c} <Icon name="close" size={12} /></button>)}
        {bs.map(c => <button key={c} onClick={() => toggle(bs, setBs)(c)}>{c} <Icon name="close" size={12} /></button>)}
        {max < MAXP && <button onClick={() => setMax(MAXP)}>Under ₹{max.toLocaleString("en-IN")} <Icon name="close" size={12} /></button>}
        {minR > 0 && <button onClick={() => setMinR(0)}>{minR}★ & up <Icon name="close" size={12} /></button>}
        {inStock && <button onClick={() => setInStock(false)}>In stock <Icon name="close" size={12} /></button>}
        <button className="clear" onClick={reset}>Clear all</button></div>}
      <div className={`shop-grid ${view}`}>
        {loading ? <SkeletonGrid n={8} />
          : pg.slice.map((p, i) => <div key={p.id} className="pop-in" style={{ animationDelay: `${i * 40}ms` }}><ProductCard p={p} list={view === "list"} /></div>)}
        {!loading && !list.length && (empty || <div className="empty"><p>No products match {q ? <>“{q}”</> : "these filters"}.</p>{active > 0 ? <button className="btn btn-dark" onClick={reset}>Reset filters</button> : <Link href="/shop" className="btn btn-dark">Browse all products</Link>}</div>)}
      </div>
      {!loading && <Pagination {...pg} />}
      <Drawer open={panel} onClose={() => setPanel(false)} title="Filters" side="left"
        footer={<div className="btn-row"><button className="btn btn-outline" onClick={reset}>Reset</button><button className="btn btn-dark" style={{ flex: 1, justifyContent: "center" }} onClick={() => setPanel(false)}>Show {list.length} products</button></div>}>
        {!cat && availCats.length > 1 && <><h5>Category</h5>{availCats.map(c => <label key={c.name} className="check"><input type="checkbox" checked={cats.includes(c.name)} onChange={() => toggle(cats, setCats)(c.name)} /><span />{c.name}</label>)}</>}
        {!brand && availBrands.length > 1 && <><h5>Brand</h5>{availBrands.map(b => <label key={b.name} className="check"><input type="checkbox" checked={bs.includes(b.name)} onChange={() => toggle(bs, setBs)(b.name)} /><span />{b.name}</label>)}</>}
        <h5>Max price: ₹{max.toLocaleString("en-IN")}</h5><input type="range" min="1000" max={MAXP} step="500" value={max} onChange={e => setMax(+e.target.value)} className="range" aria-label="Maximum price" />
        <h5>Rating</h5><div className="sizes">{[0, 4, 4.5].map(r => <button key={r} className={minR === r ? "on" : ""} onClick={() => setMinR(r)}>{r ? `${r}★ & up` : "Any"}</button>)}</div>
        <h5>Availability</h5><label className="check"><input type="checkbox" checked={inStock} onChange={e => setInStock(e.target.checked)} /><span />In stock only</label>
      </Drawer>
    </main>
  );
}
