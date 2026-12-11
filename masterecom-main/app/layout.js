import { brand, title } from "@/lib/brand";
import "./globals.css";
import "./store.css";
import "./bloom.css";
import { StoreProvider } from "@/components/Store";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Motion from "@/components/Motion";
import SmoothScroll from "@/components/SmoothScroll";
import SearchOverlay from "@/components/SearchOverlay";
import QuickView from "@/components/QuickView";
import Intro from "@/components/Intro";
import BottomBar from "@/components/BottomBar";
import CompareBar from "@/components/CompareBar";
import LiveData from "@/components/LiveData";
import { loadCatalog, brandCss, site } from "@/lib/data/live";
export const dynamic = "force-dynamic"; // products, prices and stock come live from bloom-backend
/* Supervision › Settings › SEO sets the default title, description, robots and share image */
export async function generateMetadata() {
  await loadCatalog();
  const seo = site.seo || {};
  const description = seo.description || `${brand.name}: ${brand.tagline}. Ecommerce by ${brand.company}.`;
  return {
    title: { default: seo.title || title(), template: `%s` }, description,
    robots: seo.robots || undefined,
    openGraph: { title: seo.title || title(), description, siteName: brand.name, images: seo.ogImage ? [seo.ogImage] : undefined },
  };
}
const themeScript = `try{var t=JSON.parse(localStorage.getItem('theme'));if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}try{if(window.self!==window.top)document.documentElement.classList.add("embed")}catch(e){document.documentElement.classList.add("embed")}`;
export default async function RootLayout({ children }) {
  const data = await loadCatalog();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {data && <style dangerouslySetInnerHTML={{ __html: brandCss() }} />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sofia+Sans:wght@400;500;600;700&display=swap" />
      </head>
      <body>
        <LiveData data={data}><StoreProvider>
          <Intro /><SmoothScroll /><Motion />
          <Header />
          {children}
          <Footer />
          <SearchOverlay /><QuickView /><BottomBar /><CompareBar />
        </StoreProvider></LiveData>
      </body>
    </html>
  );
}
