import { Suspense } from 'react';
import './tokens.css';
import './globals.css';
import { AuthProvider } from '../lib/auth-context';
import { CartProvider } from '../lib/cart-context';
import { SiteConfigProvider } from '../lib/site-config-context';
import ScrollRestorationManager from '../components/ScrollRestorationManager';
import MobileBottomNav from '../components/MobileBottomNav';
import { logger } from '../lib/logger';
import {
  buildOrganizationJsonLd,
  buildRootSeoMetadata,
  fetchSeoConfigStrict,
  serializeJsonLd,
} from '../lib/seo';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1';

async function fetchSiteConfigStrict() {
  try {
    const res = await fetch(`${SERVER_API_BASE}/public/site`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.config) {
      const error = body?.error?.message || `Failed to load site configuration (${res.status}).`;
      logger.warn('SSR site config fetch failed', { status: res.status, error });
      return { config: null, error };
    }
    return { config: body.config, error: '' };
  } catch (err) {
    if (err?.digest !== 'DYNAMIC_SERVER_USAGE') {
      logger.warn('SSR site config unreachable', { error: err?.message });
    }
    return { config: null, error: err?.message || 'Site configuration API unreachable.' };
  }
}

export async function generateMetadata() {
  return buildRootSeoMetadata();
}

const PRE_PAINT_SCROLL_SCRIPT = `(function(){try{var nav=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0];var t=nav&&nav.type;if(t!=='reload'&&t!=='back_forward')return;var raw=sessionStorage.getItem('pd_scroll_positions_v1');if(!raw)return;var map=JSON.parse(raw);var k=location.pathname+location.search+location.hash;var e=map&&map[k];var y=e&&typeof e.y==='number'?e.y:0;if(y<=0)return;if('scrollRestoration'in history){history.scrollRestoration='manual';}document.documentElement.setAttribute('data-restoring-scroll','1');var done=false;var clear=function(){if(done)return;done=true;document.documentElement.removeAttribute('data-restoring-scroll');};var jump=function(){if(document.querySelector('[data-page-loading="true"]'))return;var maxY=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);var target=Math.min(y,maxY);if(target>0){window.scrollTo({top:target,left:0,behavior:'instant'});}if(maxY>=y-4){clear();}};if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){jump();requestAnimationFrame(jump);},{once:true});}else{jump();requestAnimationFrame(jump);}setTimeout(clear,900);}catch(e){}})();`;

/**
 * Root layout fetching `site:global` live from PostgreSQL with zero hardcoded fallback copy.
 */
export default async function RootLayout({ children }) {
  const [{ config: siteConfig, error: siteConfigError }, seoConfig] = await Promise.all([
    fetchSiteConfigStrict(),
    fetchSeoConfigStrict(),
  ]);
  const orgJsonLd = buildOrganizationJsonLd(seoConfig);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_SCROLL_SCRIPT }} />
        {orgJsonLd && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }}
          />
        )}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://images.pexels.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://images.pexels.com" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&family=Red+Hat+Mono:wght@500;600&display=swap"
        />
      </head>
      <body suppressHydrationWarning>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <SiteConfigProvider initialSiteConfig={siteConfig} initialError={siteConfigError}>
          <AuthProvider>
            <CartProvider>
              <Suspense fallback={null}>
                <ScrollRestorationManager />
              </Suspense>
              {children}
              <MobileBottomNav />
            </CartProvider>
          </AuthProvider>
        </SiteConfigProvider>
      </body>
    </html>
  );
}
