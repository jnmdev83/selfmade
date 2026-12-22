'use client';

import { createContext, useContext } from 'react';

const SiteConfigContext = createContext({
  siteConfig: null,
  siteConfigError: '',
});

/**
 * Provides the PostgreSQL-backed `site:global` configuration fetched on SSR in RootLayout.
 * Intentionally carries zero hardcoded fallback copy.
 */
export function SiteConfigProvider({ initialSiteConfig = null, initialError = '', children }) {
  return (
    <SiteConfigContext.Provider
      value={{ siteConfig: initialSiteConfig, siteConfigError: initialError }}
    >
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
