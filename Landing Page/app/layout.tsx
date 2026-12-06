import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import '@fortawesome/fontawesome-svg-core/styles.css';
import { config } from '@fortawesome/fontawesome-svg-core';
import './globals.css';
import { loadLandingSettings, readSetting } from '../lib/landing-server';
import { SITE_URL } from '../lib/api-config';
import { AppProviders } from '../components/providers/AppProviders';

config.autoAddCss = false;

const jakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const FALLBACK_TITLE = 'CariKostKita | Platform Pencarian & Pengelolaan Kost Terpercaya';
const FALLBACK_DESCRIPTION =
  'Temukan kost nyaman di Pekanbaru dan seluruh Indonesia lewat platform web maupun aplikasi Android CariKostKita. Foto asli, chat langsung pemilik, booking kamar, dan tanpa perantara.';
const FALLBACK_KEYWORDS =
  'cari kost pekanbaru, kost UIR, kost UNRI, kost mahasiswa, portal carikostkita, APK CariKostKita, sewa kamar kost';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await loadLandingSettings();

  const siteName = readSetting(settings, 'appName', 'app_name', 'CariKostKita');
  const title = readSetting(settings, 'siteTitle', 'site_title', FALLBACK_TITLE);
  const description = readSetting(settings, 'siteDescription', 'site_description', FALLBACK_DESCRIPTION);
  const rawKeywords = readSetting(settings, 'metaKeywords', 'meta_keywords', FALLBACK_KEYWORDS);
  const ogImage = readSetting(settings, 'ogImageUrl', 'og_image_url', '/og-placeholder.svg');

  const keywords = rawKeywords
    .split(',')
    .map((keyword) => keyword.trim())
    .filter(Boolean);

  const faviconUrl = readSetting(settings, 'faviconUrl', 'favicon_url', '/icon.png');
  const appIconUrl = readSetting(settings, 'appIconUrl', 'app_icon_url', '/icon.png');

  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    keywords,
    alternates: { canonical: './' },
    manifest: '/manifest.webmanifest',
    icons: {
      icon: faviconUrl || '/icon.png',
      shortcut: faviconUrl || '/icon.png',
      apple: appIconUrl || '/icon.png',
    },
    authors: [{ name: 'Tim CariKostKita' }],
    openGraph: {
      type: 'website',
      url: `${SITE_URL}/`,
      title,
      description,
      siteName,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `Pratinjau Platform ${siteName}` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
    verification: {
      google: '9YA1rPr3OQTa9FeczFtY2ToC-l01Mfh9Nz9xeT_yiwc',
    },
  };
}

export const viewport: Viewport = {
  themeColor: '#790F13',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={jakartaSans.variable}>
      <head>
        <meta name="google-site-verification" content="9YA1rPr3OQTa9FeczFtY2ToC-l01Mfh9Nz9xeT_yiwc" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className={`${jakartaSans.className} antialiased bg-[#FCFAF5] text-[#261B19]`}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
