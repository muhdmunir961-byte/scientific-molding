/**
 * ModuleGallery — the photos uploaded for one training module.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY IT RENDERS NOTHING WHEN IT HAS NOTHING
 *
 *  Same rule as Bug 5's fix on the About grid: a frame with no photograph is a
 *  brand-gradient tile, and a row of those reads as a broken page rather than as
 *  photographs not yet taken. So the component returns null for a module with no
 *  photos, and hides individual categories that are empty.
 *
 *  That matters more here than in About: there are seven modules and 28
 *  categories between them, and on day one every one of them is empty. Rendering
 *  the containers would put 28 gradient tiles on the page.
 *
 *  ── Why the categories are separate sections ────────────────────────────
 *  The client asked for photos grouped by activity — Lecture, Practical,
 *  Discussion, Presentation — because that is how a training session is
 *  structured and how someone choosing a programme wants to see it. Flattening
 *  them into one list would lose the grouping the panel is built around.
 *
 *  ── Why every frame is the same 4:3, and why nothing is stretched ───────
 *  The frame used to take its ratio from each file (`auto`), which produced a
 *  row of mismatched tiles: a 4:3 camera photo next to a 16:9 screenshot. And
 *  because the image was positioned absolutely with `width/height: 100%` and no
 *  `object-fit`, `auto` also STRETCHED it — measured at 25% and 43% distortion
 *  on two real module photos.
 *
 *  Two rules now, and they are separate:
 *    - the frame is uniform (a 4:3 landscape by default), so a row lines up;
 *    - the image is `object-fit: cover`, so it is cropped, never stretched.
 *
 *  A hand-drawn crop still wins: `frameStyle` returns the crop's own ratio and
 *  an offset oversized image, which is the whole point of the crop editor. What
 *  changed is only the no-crop default, which is now a real frame rather than
 *  "whatever shape the file is, squashed into a square".
 * ════════════════════════════════════════════════════════════════════════
 */

import { galleryFor } from '@/lib/gallery';
import { PHOTO_CATEGORIES } from '@/lib/modules';
import { imageAvailable } from '@/lib/gallery-availability';
import { frameStyle } from '@/lib/image-crop';

export interface ModuleGalleryProps {
  /** Canonical module slug. */
  moduleSlug: string;
  /** Module title, for the gallery's accessible name. */
  moduleTitle: string;
}

export default function ModuleGallery({ moduleSlug, moduleTitle }: ModuleGalleryProps) {
  const gallery = galleryFor(moduleSlug);

  /*
   * Categories with at least one photo whose file resolves.
   *
   * `imageAvailable` is the server-side check from the Bug 5 fix — a manifest
   * entry can name a file that was never uploaded, and an entry is not the same
   * as an image.
   */
  const populated = PHOTO_CATEGORIES.map((category) => ({
    ...category,
    images: gallery[category.slug].filter((image) => imageAvailable(image.url)),
  })).filter((category) => category.images.length > 0);

  if (populated.length === 0) return null;

  return (
    <div className="module-gallery">
      {populated.map((category) => (
        <section className="module-gallery-category" key={category.slug}>
          <h3 className="module-gallery-category-title">{category.label}</h3>

          {/*
            * A sideways strip rather than a wrapping grid.
            *
            * A module can hold any number of photographs, and a grid pushed the
            * rest of the page down by several screens once a category passed
            * about six. The strip keeps the section height bounded, and swipe /
            * trackpad / shift-wheel work because it is a native scroll container.
            */}
          <ul className="module-gallery-strip">
            {category.images.map((image) => {
              /*
               * `landscape` rather than `auto`: a gallery is a set, and a set
               * with per-file shapes does not line up. 4:3 is the shape the
               * session photographs are shot in.
               */
              const aspect = image.aspect && image.aspect !== 'auto' ? image.aspect : 'landscape';
              const frame = frameStyle(image.crop ?? null, aspect);

              return (
                <li className="module-gallery-slide" key={image.key}>
                  <figure className="module-gallery-figure">
                    <div
                      className={`module-gallery-frame${frame.fitted ? ' is-fitted' : ''}`}
                      style={{ aspectRatio: frame.ratio }}
                    >
                      {/* A plain <img>: these come from an operator's camera at
                          unknown dimensions, and the frame adapts to each file
                          rather than reserving a ratio from declared numbers. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image.url}
                        alt={image.alt || `${category.label} at ${moduleTitle}`}
                        loading="lazy"
                        style={frame.imageStyle}
                      />
                    </div>
                    {image.caption && (
                      <figcaption className="module-gallery-caption">
                        {image.caption}
                      </figcaption>
                    )}
                  </figure>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
