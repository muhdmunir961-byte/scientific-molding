import type { DocContent } from '@/lib/portal/library-text';

/**
 * A document read as a page.
 *
 * ── Why the blocks come from a converter rather than from the PDF ───────
 * A PDF is a page description: it says "draw these glyphs at these
 * coordinates". Rebuilding paragraphs, lists and headings from it at runtime
 * would mean shipping a layout engine to every phone. The converter does that
 * once, offline, and what arrives here is already typed — a heading is a
 * heading, a list item is a list item.
 *
 * ── Why the page number is a divider and not a footer ───────────────────
 * The extracted text has no reliable page geometry, so a printed page can
 * start or end mid-sentence. Calling the divider "Page 2" would be a promise
 * about pagination that this rendering does not make; it marks where the
 * original turned the page, which is what a reader needs to find the same
 * passage in the source.
 */
export default function DocReader({ content }: { content: DocContent }) {
  const image = content.image ? `/library/${content.image}` : null;

  /* One scanned page: show it as a picture. A scan has no text to paste, and
     an <img> is still a page in the portal rather than a PDF viewer. */
  if (image) {
    return (
      <figure className="doc-scan">
        <img src={image} alt="The document, as supplied by the trainer" />
        <figcaption>
          This document was supplied as a scanned page, so it is shown as an image
          rather than as text. It reads the same as the original.
        </figcaption>
      </figure>
    );
  }

  const blocks = content.blocks;

  return (
    <div className="doc-reader">
      {blocks.map((block, index) => {
        if (block.type === 'page') {
          return (
            <p className="doc-page-mark" key={`page-${index}`}>
              <span>Page {block.text}</span>
            </p>
          );
        }
        if (block.type === 'h2') {
          return (
            <h2 className="doc-h" key={`h-${index}`}>
              {block.text}
            </h2>
          );
        }
        if (block.type === 'li') {
          return (
            <p className="doc-li" key={`li-${index}`}>
              <span aria-hidden="true">—</span> {block.text}
            </p>
          );
        }
        if (block.type === 'num') {
          return (
            <p className="doc-num" key={`num-${index}`}>
              {block.text}
            </p>
          );
        }
        return (
          <p className="doc-p" key={`p-${index}`}>
            {block.text}
          </p>
        );
      })}
    </div>
  );
}
