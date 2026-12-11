import { Fragment } from "react";
import Link from "next/link";
import HeroMedia from "@/components/HeroMedia";
import Marquee from "@/components/Marquee";
import Reveal from "@/components/Reveal";
import ChapterRail from "@/components/ChapterRail";
import Interlude, { NextUp } from "@/components/Interlude";
import CardStory from "@/components/CardStory";
import { Stats, FlashSale, Brands, FAQ, AppPromo } from "@/components/Extras";
import { Categories, ProductGrid, Perks, Reviews, Newsletter } from "@/components/Shop";
import { Stories, RecentlyViewed } from "@/components/Marketing";
import { MemberTeaser } from "@/components/Auth";
import { TrendingRail, NewRail, BestRail, RecommendedRail } from "@/components/HomeRails";
import { NewThisWeek, FestiveDeals, LookBook } from "@/components/Visual";
import { SmartSearch, Occasions, DailyDrop, Compare, PriceWatch, ShotByYou, OrderTracker } from "@/components/NewSections";
import PromoBanners from "@/components/PromoBanners";
import { faqs } from "@/lib/services/catalog";
import { loadCatalog, site, sectionOn, sectionTitle, sectionPos } from "@/lib/data/live";

const u = id => `https://images.unsplash.com/${id}?w=1400&q=80&auto=format&fit=crop`;
const Eyebrow = ({ children }) => <span className="eyebrow"><i className="odot" />{children}</span>;

/*
  The home page is one journey in four chapters. Each chapter opens with a photo
  interlude; the side rail tracks progress and the background shifts per chapter.

    Welcome   hero, your live order (members), member invite (guests), fresh in this week
    Discover  stories, perks, shop by occasion, 3D category ring
    Shop      browse  → featured picks, daily drop
              deals   → flash sale, festive deals
              decide  → compare, shop the look, price watch
    Pay       pinned card story, stats (dark)
    Belong    customer photos, reviews, brands, moments, recently viewed, FAQ, app,
              smart search (members), newsletter

  Storefront › Homepage in Supervision can hide sections and reorder them inside each chapter;
  the chapter intros stay as designed. Without the backend, every section shows in this order.
*/
/* [section type, element] pairs → visible ones, in Supervision's order */
const pick = list => list.filter(([k]) => sectionOn(k)).map((x, i) => [...x, i]).sort((a, b) => (site.sections ? sectionPos(a[0]) - sectionPos(b[0]) : a[2] - b[2])).map(([k, el]) => <Fragment key={k}>{el}</Fragment>);

export default async function Home() {
  await loadCatalog();
  const heroBanners = site.banners.filter(b => b.placement === "home-hero");
  return (
    <main className="home">
      <ChapterRail />

      {/* welcome */}
      {pick([["hero", <HeroMedia banners={heroBanners} />], ["order-tracker", <OrderTracker />], ["member-teaser", <MemberTeaser />], ["new-this-week", <NewThisWeek />]])}

      <div data-chapter="discover">
        <Interlude id="discover" title="Discover what moves you" sub="Start with a category. We'll remember it and tailor everything after."
          links={[["Travel", "/shop?cat=Travel"], ["Home", "/shop?cat=Home%20%26%20Living"], ["Gifts", "/shop?cat=Beauty"]]}
          imgs={[{ id: "photo-1488646953014-85cb44e25828", tag: "Travel" }, { id: "photo-1513885535751-8b9238bd345a", tag: "Gifting" }, { id: "photo-1484101403633-562f891dc89a", tag: "Home" }]} />
        {pick([["stories", <Stories />], ["perks", <Perks />], ["occasions", <Occasions />], ["categories", <Categories />]])}
        <NextUp href="#ch-shop">See what's trending for you</NextUp>
      </div>

      <div data-chapter="shop">
        <Interlude id="shop" title="Shop what you love" sub="Picks led by your favourite category, then the steals of the day."
          links={[["Bestsellers", "/shop"], ["New in", "/shop?sort=new"], ["Under ₹2,000", "/shop?sort=low"]]}
          imgs={[{ id: "photo-1445205170230-053b83016050", tag: "Fashion" }, { id: "photo-1505740420928-5e560c06d30e", tag: "Audio" }, { id: "photo-1483985988355-763728e1935b", tag: "Trending" }]} />
        {pick([
          ["product-grid", <ProductGrid />], ["trending", <TrendingRail title={sectionTitle("trending")} />], ["new-arrivals", <NewRail title={sectionTitle("new-arrivals")} />], ["daily-drop", <DailyDrop />],
          ["marquee", <Marquee text="Free delivery · 5% cashback · Easy returns · Tap to pay" />], ["promo-banners", <PromoBanners banners={site.banners.filter(b => b.placement === "home-promo")} />],
          ["flash-sale", <FlashSale title={sectionTitle("flash-sale")} />], ["festive-deals", <FestiveDeals />],
          ["compare", <Compare />], ["lookbook", <LookBook />], ["price-watch", <PriceWatch />], ["best-sellers", <BestRail title={sectionTitle("best-sellers")} />],
        ])}
        <NextUp href="#ch-pay">Now see how fast checkout is</NextUp>
      </div>

      <div data-chapter="pay" className="chapter-dark">
        <Interlude id="pay" title="Pay in a single tap" sub="Keep scrolling: the card shows you how it works."
          imgs={[{ id: "photo-1556742049-0cfed4f6a45d", tag: "Tap to pay" }, { id: "photo-1524805444758-089113d48a6d", tag: "Wearables" }, { id: "photo-1563013544-824ae1b704d3", tag: "Secure" }]} />
        {pick([["card-story", <CardStory />], ["stats", <Stats />]])}
      </div>

      <div data-chapter="belong">
        <Interlude id="belong" title="Belong to something in bloom" sub="Rewards, experiences and a community of happy shoppers."
          links={[["Moments", "#moments"], ["Bestsellers", "/shop"]]}
          imgs={[{ id: "photo-1517841905240-472988babdf9", tag: "Community" }, { id: "photo-1517649763962-0c623066013b", tag: "Sport" }, { id: "photo-1519741497674-611481863552", tag: "Moments" }]} />
        {pick([["shot-by-you", <ShotByYou />], ["testimonials", <Reviews />], ["brands", <Brands />], ["moments", <section className="wrap moments" id="moments">
          <div className="moments-img clip-reveal"><img src={u("photo-1414235077428-338989a2e8c0")} alt="Chef's table dinner experience" /></div>
          <div>
            <Reveal><Eyebrow>BLOOM MOMENTS</Eyebrow></Reveal>
            <Reveal as="h2" className="mega sm" delay={100}>Experiences that ignite your passions</Reveal>
            <Reveal delay={200}><p className="lead">Curated sports, travel, food and entertainment, unlocked with the points you earn on every order.</p></Reveal>
            <Reveal delay={300}><Link className="btn btn-dark" href="/account/points">Redeem your points</Link></Reveal>
          </div>
        </section>], ["recommended", <RecommendedRail title={sectionTitle("recommended")} />], ["recently-viewed", <RecentlyViewed />], ["faq", <FAQ items={site.pages && faqs.length ? faqs.slice(0, 4).map(f => [f[1], f[2]]) : undefined} />],
          ["app", <AppPromo />], ["smart-search", <SmartSearch />], ["newsletter", <Newsletter />]])}
      </div>
    </main>
  );
}
