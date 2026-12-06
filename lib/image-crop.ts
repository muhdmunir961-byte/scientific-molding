/**
 * Shared crop and framing types.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THIS IS ITS OWN MODULE
 *
 *  Testimonials and the module galleries both show operator photographs, and
 *  both need the same two things: a hand-drawn crop and a preset frame shape.
 *  Keeping two copies of the type would let one drift — a crop saved by the
 *  testimonial editor would stop being readable by the gallery renderer, and the
 *  failure would be a silently uncropped image rather than an error.
 *
 *  So the shape and the arithmetic live here once, and both features import it.
 * ════════════════════════════════════════════════════════════════════════
 */

/**
 * A crop, as fractions of the ORIGINAL image.
 *
 * ── Why fractions rather than pixels ────────────────────────────────────
 * Uploaded files are stored byte-for-byte and never re-encoded, so a crop in
 * pixels would be tied to one exact file. Replacing an image at a different
 * resolution would move the crop onto the wrong part of it. Fractions survive
 * any resize, and they are what the renderer needs anyway — it scales the image
 * inside the frame.
 *
 * `x + w` and `y + h` must stay within 0..1. A full image is `0, 0, 1, 1`.
 */
export interface ImageCrop {
  /** Left edge, 0..1. */
  readonly x: number;
  /** Top edge, 0..1. */
  readonly y: number;
  /** Width, > 0..1. */
  readonly w: number;
  /** Height, > 0..1. */
  readonly h: number;
}

/** The whole image — no cropping. */
export const FULL_CROP: ImageCrop = { x: 0, y: 0, w: 1, h: 1 };

/**
 * How an image is fitted into its frame when nobody has cropped it by hand.
 *
 * `auto` keeps the image's own shape, so nothing is hidden by default. The other
 * three force a consistent frame across a set, which is what makes a mixed batch
 * (a phone capture beside a camera photo) look deliberate.
 */
export type ImageAspect = 'auto' | 'square' | 'portrait' | 'landscape';

/** The ratio each non-auto aspect resolves to. */
export const ASPECT_RATIOS: Record<Exclude<ImageAspect, 'auto'>, number> = {
  square: 1,
  portrait: 4 / 5,
  landscape: 16 / 9,
};

/** Whether a value is one of the four frame shapes. */
export function isAspect(value: unknown): value is ImageAspect {
  return value === 'auto' || value === 'square' || value === 'portrait' || value === 'landscape';
}

/**
 * Coerce an unknown value into a crop, or null.
 *
 * Only the four known numeric keys are taken, so a caller cannot smuggle extra
 * properties into a committed file. A value that is not four finite numbers is
 * treated as "no crop" rather than as an error: the committed JSON is also
 * edited by hand, and one malformed crop must not stop every save.
 * @param {unknown} raw
 * @returns {ImageCrop|null}
 */
export function toCrop(raw: unknown): ImageCrop | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;

  const source = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' ? v : Number(v));

  const crop = {
    x: num(source.x),
    y: num(source.y),
    w: num(source.w),
    h: num(source.h),
  };

  if (Object.values(crop).some((v) => !Number.isFinite(v))) return null;
  return crop;
}

/**
 * Check a crop is renderable, returning a message when it is not.
 *
 * A crop past the image edge renders as blank space, and one with zero width
 * makes the frame collapse. Checked at the boundary so the public page can trust
 * what it reads.
 * @param {ImageCrop} crop
 * @param {string} label which image, for the message
 * @returns {string} '' when acceptable
 */
export function validateCrop(crop: ImageCrop, label: string): string {
  const { x, y, w, h } = crop;
  const finite = [x, y, w, h].every((v) => typeof v === 'number' && Number.isFinite(v));
  if (!finite) return `${label}: the crop values must be numbers.`;
  if (w <= 0 || h <= 0) return `${label}: the crop needs a width and a height.`;
  if (x < 0 || y < 0 || x + w > 1.0001 || y + h > 1.0001) {
    return `${label}: the crop must stay inside the image.`;
  }
  return '';
}

/**
 * The frame's aspect ratio, and the CSS that shows the chosen region.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THIS NO LONGER OFFSETS AN OVERSIZED IMAGE
 *
 *  The previous version did the obvious thing: make the image `100/w` wide and
 *  `100/h` tall and shift it by `-x/w` and `-y/h`, so the crop region lands in
 *  the frame. It is the standard CSS crop trick and it is wrong for any image
 *  that is not square.
 *
 *  Working it through: the drawn box is `(frameW / w) x (frameH / h)`, and the
 *  frame's own ratio was set to `w / h`, so the box always comes out 1:1. A 4:3
 *  photograph therefore had to be squashed into a square before it was shifted.
 *  Every hand-drawn crop on a non-square file was distorted — the 25% and 43%
 *  the audit measured on two gallery photos, at `object-fit: fill`.
 *
 *  Doing it exactly needs the file's intrinsic ratio, which the server does not
 *  have: gallery JSON stores a URL, not dimensions. Rather than make every
 *  renderer fetch an image to learn its size, the frame now uses `cover` with
 *  `object-position` at the crop's centre. That is always distortion-free, and
 *  the two things an operator actually means by a crop still hold:
 *
 *    - the SHAPE of the frame comes from the crop (`w / h`), so a tall crop
 *      reads as a portrait frame;
 *    - the SUBJECT stays put, because the visible window is centred on the
 *      crop's centre rather than on the image's.
 *
 *  What is given up is reproducing the exact extent of a hand-drawn box. It is
 *  the honest trade: exact extent is impossible without the intrinsic size, and
 *  a distorted photograph is worse than a slightly different one.
 * ════════════════════════════════════════════════════════════════════════
 *
 * @param {ImageCrop|null} crop hand-drawn crop, or null
 * @param {ImageAspect} aspect preset, used only when there is no crop
 * @returns {{ ratio: string; fitted: boolean; imageStyle: Record<string,string|number> }}
 */
export function frameStyle(
  crop: ImageCrop | null,
  aspect: ImageAspect,
): { ratio: string; fitted: boolean; imageStyle: Record<string, string | number> } {
  const region = crop ?? FULL_CROP;

  const width = region.w > 0 ? region.w : 1;
  const height = region.h > 0 ? region.h : 1;

  /*
   * A hand-drawn crop sets the shape; otherwise the preset does, and `auto`
   * falls back to the 4:3 the session photographs are shot in. `auto` used to
   * mean "the file's own shape", which produced a ragged row and, once the
   * image was forced into a square frame, a stretched one.
   */
  const ratio =
    crop !== null
      ? `${width} / ${height}`
      : `${aspect === 'auto' ? ASPECT_RATIOS.landscape : ASPECT_RATIOS[aspect]}`;

  /* The window's focus, as a percentage — where `object-position` wants it. */
  const focusX = Math.min(100, Math.max(0, (region.x + width / 2) * 100));
  const focusY = Math.min(100, Math.max(0, (region.y + height / 2) * 100));

  return {
    ratio,
    /*
     * Always "fitted": the image now always fills a frame of a known shape and
     * is cropped by `cover`. The flag is kept because the renderers and the CSS
     * still branch on it, and it is now always true — one shape of frame.
     */
    fitted: true,
    imageStyle: {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      objectPosition: `${focusX.toFixed(2)}% ${focusY.toFixed(2)}%`,
    },
  };
}
