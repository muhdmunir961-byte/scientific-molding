'use client';

/**
 * Photos for the result sheet — taken or chosen here, printed with the report.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY THE PHOTO IS RESIZED IN THE BROWSER
 *
 *  A phone photo is 3–8 MB. Four of them is a data URL big enough to make the
 *  sheet sluggish and, on a weaker phone, to fail the print dialog outright.
 *  So each file is drawn onto a canvas at a maximum of 1400px on its long edge
 *  and re-encoded as JPEG before it ever reaches the page.
 *
 *  That is also why the file is never uploaded: the sheet is a document, not a
 *  submission. Keeping the bytes on the device means the photo prints and never
 *  leaves the engineer's phone — which is the right default for a customer's
 *  mould.
 *
 *  ── Why `createImageBitmap` and not an `<img>` ---------------------------------
 *  Decoding through an `<img>` on the main thread blocks for longer than the
 *  user expects on a modern 48MP file, and it silently ignores EXIF rotation, so
 *  a photo taken sideways prints sideways. `createImageBitmap(file,
 *  { imageOrientation: 'from-image' })` handles both: it decodes off the main
 *  thread and applies the camera's orientation.
 * ════════════════════════════════════════════════════════════════════════
 */

import { useCallback, useRef, useState } from 'react';

/** Longest edge of a stored photo, in pixels. */
const MAX_EDGE = 1400;

/** Refuse anything bigger than this before decoding it. */
const MAX_BYTES = 25 * 1024 * 1024;

/** JPEG quality for the re-encode. 0.85 is indistinguishable in print. */
const QUALITY = 0.85;

/** How many photos one sheet carries. */
export const MAX_PHOTOS = 4;

/** One photo on the sheet. */
export interface SheetPhoto {
  /** Stable id, for React and for removing one photo. */
  readonly id: string;
  /** `data:image/jpeg;base64,…` — already resized. */
  readonly src: string;
  /** Editable, prints under the photo. */
  readonly caption: string;
}

/**
 * Decode, rotate and shrink one file into a data URL.
 * @param {File} file
 * @returns {Promise<string>}
 */
async function prepare(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('That is not an image.');
  }
  if (file.size > MAX_BYTES) {
    throw new Error('That photo is over 25 MB. Take a smaller one.');
  }

  const scale = (width: number, height: number): [number, number] => {
    const longest = Math.max(width, height);
    if (longest <= MAX_EDGE) return [width, height];
    const factor = MAX_EDGE / longest;
    return [Math.round(width * factor), Math.round(height * factor)];
  };

  /*
   * The fast path. `imageOrientation: 'from-image'` is what makes a portrait
   * phone photo come out portrait rather than on its side.
   */
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const [width, height] = scale(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      throw new Error('The browser could not prepare that photo.');
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', QUALITY);
  }

  /* Older browsers: read the file and draw it through an <img>. Slower, still
     correct, and the sheet does not depend on the newer API existing. */
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('That file could not be read.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('That image could not be decoded.'));
      image.onload = () => {
        const [width, height] = scale(image.naturalWidth, image.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('The browser could not prepare that photo.'));
          return;
        }
        ctx.drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', QUALITY));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function PhotoAttachments({
  photos,
  onChange,
}: {
  photos: readonly SheetPhoto[];
  onChange: (next: readonly SheetPhoto[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const add = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setError('');
      setBusy(true);

      const room = MAX_PHOTOS - photos.length;
      const chosen = [...files].slice(0, Math.max(0, room));

      try {
        const prepared: SheetPhoto[] = [];
        for (const file of chosen) {
          const src = await prepare(file);
          prepared.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            src,
            caption: '',
          });
        }
        onChange([...photos, ...prepared]);
        if (files.length > room) {
          setError(`A sheet holds ${MAX_PHOTOS} photos. The extra ones were skipped.`);
        }
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : 'That photo could not be added.');
      } finally {
        setBusy(false);
        if (inputRef.current) inputRef.current.value = '';
      }
    },
    [onChange, photos],
  );

  const remove = (id: string) => onChange(photos.filter((photo) => photo.id !== id));

  const caption = (id: string, value: string) =>
    onChange(photos.map((photo) => (photo.id === id ? { ...photo, caption: value } : photo)));

  const full = photos.length >= MAX_PHOTOS;

  return (
    <div className="sheet-section sheet-photos-block">
      <div className="sheet-photos-head">
        <h3>Photos</h3>
        <span className="portal-small portal-muted">
          {photos.length} of {MAX_PHOTOS} · resized on this device, never uploaded
        </span>
      </div>

      <ul className="sheet-photos">
        {photos.map((photo) => (
          <li key={photo.id} className="sheet-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.src} alt={photo.caption || 'Part photo'} />
            {/*
              * The caption is typed into an input, and an input cannot print.
              * So the text is also rendered as a plain span that only exists on
              * paper — same string, one for editing, one for the report. Hiding
              * the input and letting the caption print as text is the only way
              * a printed sheet carries the words that were typed.
              */}
            {photo.caption && <span className="sheet-photo-caption">{photo.caption}</span>}
            <div className="sheet-photo-tools no-print">
              <input
                value={photo.caption}
                placeholder="Caption — gate, short shot, defect…"
                aria-label="Photo caption"
                onChange={(event) => caption(photo.id, event.target.value)}
              />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => remove(photo.id)}
                title="Remove"
              >
                ×
              </button>
            </div>
          </li>
        ))}

        {!full && (
          <li className="sheet-photo sheet-photo-add no-print">
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void add(event.dataTransfer.files);
              }}
              data-dragging={dragging}
            >
              <span aria-hidden="true">+</span>
              {busy ? 'Preparing…' : 'Add a photo'}
            </button>
          </li>
        )}
      </ul>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => void add(event.target.files)}
      />

      {error && (
        <p className="sheet-photo-error no-print" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
