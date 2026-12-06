import LandingClient from './landing-client';
import { loadLandingSettings, loadLandingAds } from '../lib/landing-server';
import { loadLandingCatalogSummary } from '../lib/landing-catalog';
import { SITE_URL } from '../lib/api-config';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const [settings, initialAds, initialCatalog] = await Promise.all([
    loadLandingSettings(),
    loadLandingAds(),
    loadLandingCatalogSummary(),
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: 'CariKostKita',
        url: SITE_URL,
        logo: `${SITE_URL}/icon.png`,
      },
      {
        '@type': 'WebSite',
        name: 'CariKostKita',
        url: SITE_URL,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SITE_URL}/cari?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingClient
        initialSettings={settings}
        initialAds={initialAds}
        initialCatalog={initialCatalog}
        initialKosts={initialCatalog.featuredKosts}
      />
    </>
  );
}
