/**
 * The brand mark — four bars, one per plastic condition.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHAT IT IS
 *
 *  Material, mould, machine, process: the four things every scientific moulding
 *  decision is made of. Four bars of descending length, in the brand orange on
 *  the off-white the site uses. It reads at 16px as a favicon and at 64px as a
 *  logo, which a wordmark cannot.
 *
 *  ── Why one component and not a file in `public/` ───────────────────────
 *  A file would need a second copy at every size, and the colours would drift
 *  the moment the palette moved. This is the same mark the favicon uses
 *  (`app/icon.svg`), inline, so the header, the footer, the portal, the admin
 *  panel and the printed sheet are all literally the same drawing.
 *
 *  ── Why it takes `tone` ─────────────────────────────────────────────────
 *  On the off-white header the mark sits on its own light tile. On the dark
 *  footer and the portal's dark display there is no tile, so the bars need the
 *  light rungs instead — a dark red bar on a near-black footer is invisible.
 * ════════════════════════════════════════════════════════════════════════
 */

export interface BrandMarkProps {
  /** Square size in pixels. 32 in the header, 20 inside a chip. */
  size?: number;
  /**
   * `light` draws the tile and the dark bars (light surfaces).
   * `dark` drops the tile and uses the light bars (dark surfaces).
   */
  tone?: 'light' | 'dark';
  /** Rounded corners on the tile. Off for a favicon-shaped mark. */
  rounded?: boolean;
  /** Extra classes, for spacing at the call site. */
  className?: string;
}

export default function BrandMark({
  size = 32,
  tone = 'light',
  rounded = true,
  className,
}: BrandMarkProps) {
  const dark = tone === 'dark';

  /*
   * Two palettes, same geometry. The light palette matches `app/icon.svg`
   * exactly so the favicon and the header cannot diverge.
   */
  const tile = dark ? 'transparent' : '#FDFBF7';
  const barTop = dark ? '#FFC93C' : '#B8420F';
  const barMid = dark ? '#FFD97A' : '#C24D10';
  const barLow = dark ? '#FFE9B8' : '#E8631C';
  const barLast = dark ? '#FFC93C' : '#FFC93C';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Scientific Molding Training Series"
    >
      <rect width="64" height="64" rx={rounded ? 14 : 0} fill={tile} />
      <rect x="14" y="16" width="36" height="6" rx="3" fill={barTop} />
      <rect x="14" y="27" width="28" height="6" rx="3" fill={barMid} />
      <rect x="14" y="38" width="20" height="6" rx="3" fill={barLow} />
      <rect x="14" y="49" width="12" height="4" rx="2" fill={barLast} />
    </svg>
  );
}
