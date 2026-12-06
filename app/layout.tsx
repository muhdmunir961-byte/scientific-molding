import type { Metadata, Viewport } from 'next';
import { Inter, Poppins } from 'next/font/google';
import './globals.css';

/**
 * Two font roles, both from PRD Section 13.1:
 *
 *   Heading — "Bold, modern sans-serif (e.g. Poppins/Sora/Inter Bold)"
 *   Body    — "Inter/IBM Plex Sans or similar — clean, highly readable at
 *              small sizes"
 *
 * Loaded through next/font rather than a <link> to Google Fonts: the files are
 * self-hosted, so there is no render-blocking request to a third-party origin,
 * no layout shift while the faces swap in, and no visitor IP sent to Google.
 *
 * Weights are limited to what the Hero actually uses. Each extra weight is
 * another file on the critical path.
 */
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  display: 'swap',
  variable: '--font-poppins',
});

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

/**
 * Site metadata.
 *
 * ── What was missing, and why it mattered ───────────────────────────────
 * The page shipped a title and a description and nothing else: no canonical, no
 * Open Graph, no Twitter card, no structured data, no `metadataBase`. Every
 * share of the link on WhatsApp or LinkedIn — which is how a Malaysian training
 * provider is actually shared — rendered as a bare grey row with no image,
 * while the page itself carries fifteen photographs.
 *
 * `metadataBase` is the piece that made the rest impossible to add correctly:
 * relative image paths need an absolute origin, and without it Next.js warns
 * and emits an unusable relative URL.
 */
export const metadata: Metadata = {
  metadataBase: new URL('https://scientificmoldings.com'),
  title: {
    default: 'Scientific Molding Training Series',
    template: '%s | Scientific Molding Training Series',
  },
  description:
    '7 structured modules. One stronger moulding organisation. Build capability, improve consistency, strengthen technical decision-making.',
  applicationName: 'Scientific Molding Training Series',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'Scientific Molding Training Series',
    title: 'Scientific Molding Training Series',
    description:
      'A seven-module injection moulding programme built on the four plastic conditions: material, mould, machine and process. HRDC claimable.',
    locale: 'en_MY',
    /*
     * The absolute R2 URL, not `/images/hero.jpg`.
     *
     * There is no `public/` directory in this project — every photograph lives
     * in Cloudflare R2 behind `assets.scientificmoldings.com`. A root-relative
     * path would have been resolved against the site origin and 404'd, which
     * for an Open Graph image means no preview at all: the platform does not
     * fall back, it just renders a bare link.
     */
    images: [
      {
        url: 'https://assets.scientificmoldings.com/images/hero.jpg',
        width: 1080,
        height: 810,
        alt: 'Technician reviewing process parameters on an injection moulding machine',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Scientific Molding Training Series',
    description:
      'A seven-module injection moulding programme built on the four plastic conditions.',
    images: ['https://assets.scientificmoldings.com/images/hero.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
  },
  /*
   * Icons are file-based: `app/icon.svg` is picked up by the framework and
   * emitted as both the favicon and the touch icon. Declaring paths here for
   * files that do not exist would have produced two more 404s.
   */
};

/**
 * `themeColor` uses the off-white section background so the mobile browser
 * chrome matches the page. `colorScheme: 'light'` reflects PRD 13.1 — the theme
 * is orange/white/yellow, with "no dark/black sections".
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  themeColor: '#FDFBF7',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${poppins.variable} ${inter.variable}`}>
      <head>
        {/*
         * Hide an already-dismissed announcement banner before first paint.
         *
         * `Banner.tsx` renders the bar on the SERVER so a visitor without
         * JavaScript still sees the notice. That means a returning visitor would
         * otherwise get a flash of a bar they already closed, so this runs
         * synchronously in `<head>` — before the browser paints anything — and
         * removes it from the DOM when the dismissal flag is set.
         *
         * This is the standard technique for exactly this problem. The
         * alternative (rendering hidden and revealing on mount) is what made the
         * banner invisible to no-JS visitors in the first place.
         *
         * Wrapped in try/catch because `sessionStorage` throws in a private
         * window with storage disabled. On failure the banner simply shows,
         * which is the safe direction: a notice that reappears is an annoyance,
         * a notice that never appears is a lost message.
         */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(sessionStorage.getItem('smts-banner-dismissed')==='1'){document.documentElement.setAttribute('data-banner-dismissed','')}}catch(e){}",
          }}
        />
        {/*
         * The CSS half of that. Kept inline and before the stylesheet so the
         * element is never painted: a stylesheet rule would arrive too late.
         */}
        <style
          dangerouslySetInnerHTML={{
            __html:
              'html[data-banner-dismissed] .announce-banner{display:none!important}',
          }}
        />
      </head>
      <body className="antialiased">
        {/*
          * Structured data for the course itself.
          *
          * This is the machine-readable version of what the page says: a
          * provider, a course, and its modules. It is what lets Google show the
          * programme rather than only the homepage, and it costs one script tag
          * because every string here is already the page's own copy.
          *
          * `Course` rather than `Product`: nothing is sold on this page, the
          * action is a proposal request. Writing it as a product would be a
          * structured-data claim the site cannot honour.
          */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'EducationalOrganization',
              name: 'Scientific Molding Training Series',
              url: 'https://scientificmoldings.com',
              description:
                'Injection moulding training built on the four plastic conditions: material, mould, machine and process.',
              areaServed: 'MY',
              founder: {
                '@type': 'Person',
                name: 'Ts. Mohd Hafiedzzul Bin Malek Riduan',
              },
              telephone: '+60124885247',
              email: 'hafiedzzul@gmail.com',
              hasOfferCatalog: {
                '@type': 'OfferCatalog',
                name: 'Scientific Moulding programmes',
                itemListElement: [
                  'Scientific Moulding Fundamentals',
                  'Processability of Thermoplastics',
                  'Fundamental of Scientific Moulding: Process Development',
                  'Scientific Moulding Process Development',
                  'Systematic Parameter Setting',
                  'Defect Troubleshooting',
                  'Process Portability',
                ].map((name) => ({
                  '@type': 'Offer',
                  itemOffered: { '@type': 'Course', name, provider: { '@type': 'EducationalOrganization', name: 'Scientific Molding Training Series' } },
                })),
              },
            }),
          }}
        />
        {children}
      </body>
    </html>
  );
}

