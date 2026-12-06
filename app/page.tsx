import EntranceLoader from '@/components/EntranceLoader';
import About from '@/components/about/About';
import Hero from '@/components/hero/Hero';
import Banner from '@/components/shared/Banner';
import { BANNER } from '@/components/shared/banner-content';
import { withOverrides } from '@/lib/admin/overrides';
import ProgramFundamentals from '@/components/programs/ProgramFundamentals';
import ProgramMaterials from '@/components/programs/ProgramMaterials';
import ProgramProcessDevelopmentM3 from '@/components/programs/ProgramProcessDevelopmentM3';
import ProgramProcessDevelopment from '@/components/programs/ProgramProcessDevelopment';
import ProgramParameterSettingM5 from '@/components/programs/ProgramParameterSettingM5';
import ProgramDefectTroubleshooting from '@/components/programs/ProgramDefectTroubleshooting';
import ProgramPathway from '@/components/programs/ProgramPathway';
import Why from '@/components/why/Why';
import TrackRecord from '@/components/track-record/TrackRecord';
import Testimonials from '@/components/testimonials/Testimonials';
import Contact from '@/components/contact/Contact';
import Footer from '@/components/footer/Footer';
import NavChrome from '@/components/nav/NavChrome';

/**
 * ── Why the home page is not cached indefinitely ────────────────────────
 * Without a `revalidate` value Next.js prerenders this route once at build time
 * and serves it with `cache-control: s-maxage=31536000` — one year. That is
 * correct for a page whose content only changes with a deploy, and wrong for
 * this one: the panel commits content changes to the repository, so the page
 * changes without anyone touching the code.
 *
 * The symptom that produced this setting was exactly the one the client
 * reported — "deploy succeeded, the site did not change". A shared cache (or a
 * browser) holding the old HTML for a year will keep serving the previous build
 * long after the new one is live, and nothing in the panel can see that.
 *
 * 60 seconds bounds that staleness while keeping the route prerendered: the
 * generated HTML is still served from cache, it just cannot be kept for longer
 * than a minute, so a fresh deploy becomes visible almost immediately.
 */
export const revalidate = 60;

/**
 * Home page.
 *
 * Composition, in scroll order — matching PRD Section 4 (Information
 * Architecture), which is explicit about the order:
 *
 *   1. `#hero`                Hero
 *   2. `#about`               About the Trainer
 *   3. `#fundamentals` …      the five programs, A → E (`#pathway` last)
 *   4. `#why`                 Why Scientific Molding
 *   5. `#track-record`        Track Record
 *   6. `#testimonials`        Testimonials        (Polish #7)
 *   7. `#contact`             Request a Proposal
 *   8. —                        Footer (no anchor; the end of the page)
 *
 * `#why` sits AFTER the programs, not before: the PRD lists it as a
 * "cross-cutting problem/benefit summary", which only reads as a summary once
 * the visitor has seen the programs it summarises.
 *
 * ── Why only the Hero is inside the loader ──────────────────────────
 * Only the Hero is above the fold and therefore part of the entrance
 * choreography. Everything below it uses `<ScrollReveal>` internally: an
 * observer that fades each block in on first view. Wrapping below-the-fold
 * sections in the loader would delay their reveal for a visitor who has already
 * scrolled to them, and would re-run the burn whenever this route is entered.
 *
 * ── Where the loader lives, and why ─────────────────────────────────
 * The loader wraps content HERE, in `page.tsx`, rather than in `layout.tsx`.
 *
 * `layout.tsx` does not remount between client-side navigations: it persists
 * across route changes. Mounting a refresh animation there would replay it on
 * every in-app link click, which is not what "plays on every page refresh"
 * means. In `page.tsx` the component mounts when the route is entered fresh,
 * which is exactly a refresh — and it stays out of the way for soft navigation.
 *
 * ── Surface alternation ─────────────────────────────────────────────
 * The dark program heroes separate the programs visually; the light bodies
 * underneath alternate so no two adjacent sections merge:
 *
 *   About                    --ds-neutral-0    (white)
 *   Program A body           off-white
 *   Program B body           white
 *   Program C body           off-white
 *   Program D body           white
 *   Program E body           off-white
 *   Why                      --ds-neutral-50   (off-white)
 *   Track Record             --ds-neutral-900  (DARK — Polish #7)
 *   Testimonials             --ds-neutral-0    (white)
 *   Contact                  --pdf-white       (white)
 *   Footer                   --pdf-dark        (dark)
 *
 * The dark Track Record was off-white until Polish #7. Two near-white surfaces
 * in a row (Track Record → Contact) gave that boundary no edge at all, and
 * everything from Program E's hero to the footer was light. The dark block puts
 * the page's strongest claim on its strongest surface and restores the
 * dark/light rhythm for the lower half of the page.
 *
 * Testimonials and Contact are both white deliberately: they are one act —
 * evidence, then the invitation that answers it — so they share a surface
 * rather than being split by a boundary that would mark nothing.
 */
export default function HomePage() {
  // Resolved on the server so the saved copy arrives as a prop; see Banner.tsx.
  const banner = withOverrides('banner.BANNER', BANNER);

  return (
    <>
      {/*
        * The skip link, and the `<main>` it targets.
        *
        * ── Why both, together ─────────────────────────────────────────────
        * A skip link that points at an element which is not a landmark is a
        * link to nowhere: the browser moves focus but a screen reader still
        * has no "main content" region to jump to. The audit found zero `<main>`
        * elements and no skip link, so a keyboard user's first Tab landed in
        * the logo and the only way down 28,000px was the Tab key, 300 times.
        *
        * The nav sits OUTSIDE `<main>` so the landmark means what it says; the
        * footer is outside it for the same reason.
        */}
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <EntranceLoader>
        <Hero />
      </EntranceLoader>
      <Banner content={banner} />
      <NavChrome />
      <main id="main" tabIndex={-1}>
      <About />
      <ProgramFundamentals />
      <ProgramMaterials />
      <ProgramProcessDevelopmentM3 />
      <ProgramProcessDevelopment />
      <ProgramParameterSettingM5 />
      <ProgramDefectTroubleshooting />
      <ProgramPathway />
      <Why />
      <TrackRecord />
      <Testimonials />
      <Contact />
      </main>
      <Footer />
    </>
  );
}
