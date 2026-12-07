'use client';

/**
 * Photos for the result sheet — added here, cropped here, printed with the report.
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
 *  ── Why `createImageBitmap` and not an `<img>` ---------------------------
 *  Decoding through an `<img>` on the main thread blocks for longer than the
 *  user expects on a modern 48MP file, and it silently ignores EXIF rotation, so
 *  a photo taken sideways prints sideways. `createImageBitmap(file,
 *  { imageOrientation: 'from-image' })` handles both: it decodes off the main
 *  thread and applies the camera's orientation.
 *
 *  ── Why the crop is stored as numbers, not baked into pixels ────────────
 *  A photo of a mould is usually 60% bench, 30% background and 10% the thing you
 *  care about. Cropping is therefore the normal case, not a flourish. But baking
 *  a crop throws away the rest of the frame forever: adjust it a second time and
 *  you are re-cropping an already-cropped image, which is how photos end up
 *  soft and pixelated in a printed report.
 *
 *  So a photo keeps its full resized pixels and a small rectangle — `x, y, w, h`
 *  in fractions of the source — and the frame shows that rectangle by
 *  positioning the image at a negative offset inside an overflow-hidden box.
 *  Re-cropping is then lossless, `Reset` is free, and the print gets exactly the
 *  same pixels the screen shows. (A CSS `background-image` would have been
 *  shorter to write and would not print: browsers leave background graphics out
 *  by default, and a report with empty photo frames is worse than no photos.)
 * ════════════════════════════════════════════════════════════════════════
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Longest edge of a stored photo, in pixels. */
const MAX_EDGE = 1400;

/** Refuse anything bigger than this before decoding it. */
const MAX_BYTES = 25 * 1024 * 1024;

/** JPEG quality for the re-encode. 0.85 is indistinguishable in print. */
const QUALITY = 0.85;

/** How many photos one sheet carries. */
export const MAX_PHOTOS = 4;

/** A rectangle in fractions of the source image. */
export interface CropRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * The frames a photo may be cropped to.
 *
 * ── Why there is no portrait option ─────────────────────────────────────
 * The frame's shape and the crop's shape must be the same number, otherwise the
 * image is stretched to fill a box it does not match. On an A4 sheet a 3:4 photo
 * is 118mm tall in a two-column grid, so two rows of them is taller than the
 * page and the report silently gains a third sheet. Landscape and square cover
 * the useful cases — a mould photo is wide — and both fit the printed grid.
 */
export const ASPECTS = [
  { id: '4:3', label: 'Landscape', ratio: 4 / 3 },
  { id: '1:1', label: 'Square', ratio: 1 },
] as const;

export type AspectId = (typeof ASPECTS)[number]['id'];

/** One photo on the sheet. */
export interface SheetPhoto {
  /** Stable id, for React and for removing one photo. */
  readonly id: string;
  /** `data:image/jpeg;base64,…` — already resized. */
  readonly src: string;
  /** Source pixel size, needed to crop without distortion. */
  readonly width: number;
  readonly height: number;
  /** Editable, prints under the photo. */
  readonly caption: string;
  /** What part of the source is shown, and in what frame. */
  readonly crop: CropRect;
  readonly aspect: AspectId;
}

/** The frame ratio for an aspect id. */
export function aspectRatio(aspect: AspectId): number {
  return ASPECTS.find((entry) => entry.id === aspect)?.ratio ?? 4 / 3;
}

/**
 * The largest rectangle of `ratio` that fits in the source, at `zoom`.
 *
 * This is the whole crop model: a zoom level and a centre. Everything else —
 * the rectangle, the clamping, the offsets — is derived, so the three cannot
 * disagree.
 */
export function cropRect(
  width: number,
  height: number,
  ratio: number,
  zoom: number,
  centreX: number,
  centreY: number,
): CropRect {
  const baseW = width / height > ratio ? height * ratio : width;
  const baseH = baseW / ratio;

  const w = Math.min(width, baseW / zoom);
  const h = Math.min(height, baseH / zoom);

  const halfW = w / 2 / width;
  const halfH = h / 2 / height;
  const cx = Math.min(Math.max(centreX, halfW), 1 - halfW);
  const cy = Math.min(Math.max(centreY, halfH), 1 - halfH);

  return {
    x: Math.max(0, cx - halfW),
    y: Math.max(0, cy - halfH),
    w: Math.min(1, w / width),
    h: Math.min(1, h / height),
  };
}

/** The default crop: centred, uncropped, in the given frame. */
export function defaultCrop(width: number, height: number, aspect: AspectId): CropRect {
  return cropRect(width, height, aspectRatio(aspect), 1, 0.5, 0.5);
}

/**
 * Inline style that shows exactly `crop` inside an `overflow: hidden` box.
 *
 * The image is enlarged to `100/w` percent and shifted so the crop rectangle
 * lands at the frame's top-left. Written out because the arithmetic is easy to
 * get subtly wrong (it is `-x/w`, not `-x`), and because the print stylesheet
 * relies on this being plain inline geometry rather than a transform.
 */
export function cropStyle(crop: CropRect): { width: string; height: string; left: string; top: string } {
  const w = Math.max(crop.w, 0.01);
  const h = Math.max(crop.h, 0.01);
  return {
    width: `${100 / w}%`,
    height: `${100 / h}%`,
    left: `${(-crop.x / w) * 100}%`,
    top: `${(-crop.y / h) * 100}%`,
  };
}

/**
 * Decode, rotate and shrink one file into a data URL.
 * @param {File} file
 * @returns {Promise<{ src: string; width: number; height: number }>}
 */
async function prepare(file: File): Promise<{ src: string; width: number; height: number }> {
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
    return { src: canvas.toDataURL('image/jpeg', QUALITY), width, height };
  }

  /* Older browsers: read the file and draw it through an <img>. Slower, still
     correct, and the sheet does not depend on the newer API existing. */
  return new Promise<{ src: string; width: number; height: number }>((resolve, reject) => {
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
        resolve({ src: canvas.toDataURL('image/jpeg', QUALITY), width, height });
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/* ================================================================ the editor */

/**
 * The crop editor for one photo.
 *
 * ── Why drag-to-pan and a zoom slider, and not eight handles ────────────
 * Eight resize handles need a hit test per handle, a cursor per handle and a
 * minimum size, and on a phone they are four pixels wide. Drag + zoom produces
 * every rectangle the handles can, with one gesture and no cursor. The frame
 * ratio is a choice of three rather than a free edge, because the printed sheet
 * has a fixed slot per photo and a free ratio would just be re-cropped by the
 * layout anyway.
 */
function CropEditor({
  photo,
  onCancel,
  onApply,
}: {
  photo: SheetPhoto;
  onCancel: () => void;
  onApply: (next: SheetPhoto) => void;
}) {
  const [aspect, setAspect] = useState<AspectId>(photo.aspect);
  const [zoom, setZoom] = useState(1);
  const [centre, setCentre] = useState({ x: 0.5, y: 0.5 });
  const [stage, setStage] = useState({ width: 0, height: 0 });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  /* Measure the stage so the pointer can be converted to source fractions. */
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const measure = () => setStage({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /* Escape closes, and the page behind must not scroll while a modal is up. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onCancel]);

  const ratio = aspectRatio(aspect);

  /* How the image is displayed inside the stage (contain). */
  const view = useMemo(() => {
    const imageRatio = photo.width / photo.height;
    if (stage.width <= 0 || stage.height <= 0) return { w: 0, h: 0, left: 0, top: 0, scale: 1 };
    const fitWidth = stage.width / stage.height > imageRatio;
    const h = fitWidth ? stage.height : stage.width / imageRatio;
    const w = fitWidth ? stage.height * imageRatio : stage.width;
    return {
      w,
      h,
      left: (stage.width - w) / 2,
      top: (stage.height - h) / 2,
      scale: w / photo.width,
    };
  }, [photo.width, photo.height, stage]);

  const crop = cropRect(photo.width, photo.height, ratio, zoom, centre.x, centre.y);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, cx: centre.x, cy: centre.y };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragRef.current;
    if (!start || view.w <= 0) return;

    /* Dragging the picture right moves the window left: the photo follows the
       finger, which is what the hand expects, not the frame. */
    const dx = (event.clientX - start.x) / view.w;
    const dy = (event.clientY - start.y) / view.h;
    setCentre({ x: start.cx - dx, y: start.cy - dy });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const apply = () =>
    onApply({
      ...photo,
      aspect,
      crop: cropRect(photo.width, photo.height, ratio, zoom, centre.x, centre.y),
    });

  /* The crop window, in stage pixels, for the dimming overlay. */
  const windowBox = {
    left: view.left + crop.x * view.w,
    top: view.top + crop.y * view.h,
    width: crop.w * view.w,
    height: crop.h * view.h,
  };

  return (
    <div className="crop-backdrop" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="crop-dialog">
        <div className="crop-head">
          <h4>Crop the photo</h4>
          <button type="button" className="crop-close" onClick={onCancel} aria-label="Close">
            ×
          </button>
        </div>

        <div
          ref={stageRef}
          className="crop-stage"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {view.w > 0 && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.src}
                alt=""
                draggable={false}
                style={{
                  position: 'absolute',
                  left: view.left,
                  top: view.top,
                  width: view.w,
                  height: view.h,
                  userSelect: 'none',
                  touchAction: 'none',
                }}
              />
              <div
                className="crop-shade"
                aria-hidden="true"
                style={{
                  clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0,
                    ${windowBox.left}px ${windowBox.top}px,
                    ${windowBox.left}px ${windowBox.top + windowBox.height}px,
                    ${windowBox.left + windowBox.width}px ${windowBox.top + windowBox.height}px,
                    ${windowBox.left + windowBox.width}px ${windowBox.top}px,
                    ${windowBox.left}px ${windowBox.top}px)`,
                }}
              />
              <div
                className="crop-window"
                aria-hidden="true"
                style={{
                  left: windowBox.left,
                  top: windowBox.top,
                  width: windowBox.width,
                  height: windowBox.height,
                }}
              />
            </>
          )}
        </div>

        <div className="crop-controls">
          <div className="crop-aspects" role="group" aria-label="Frame shape">
            {ASPECTS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                data-active={entry.id === aspect}
                onClick={() => setAspect(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>

          <label className="crop-zoom">
            <span>Zoom</span>
            <input
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
              aria-label="Zoom"
            />
            <span className="crop-zoom-value">{zoom.toFixed(2)}×</span>
          </label>
        </div>

        <div className="crop-actions">
          <button
            type="button"
            className="crop-button"
            onClick={() => {
              setZoom(1);
              setCentre({ x: 0.5, y: 0.5 });
              setAspect(photo.aspect);
            }}
          >
            Reset
          </button>
          <span className="crop-hint">Drag the photo to reposition · Esc to cancel</span>
          <button type="button" className="crop-button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="crop-button" data-variant="primary" onClick={apply}>
            Apply crop
          </button>
        </div>
      </div>
    </div>
  );
}

/* ================================================================== the list */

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
  const [editing, setEditing] = useState<string | null>(null);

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
          const { src, width, height } = await prepare(file);
          prepared.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            src,
            width,
            height,
            caption: '',
            aspect: '4:3',
            crop: defaultCrop(width, height, '4:3'),
          });
        }
        onChange([...photos, ...prepared]);
        if (files.length > room) {
          setError(`A sheet holds ${MAX_PHOTOS} photos. The extra ones were skipped.`);
        }
        /* Open the crop editor on the first new photo: a fresh photo almost
           always has something to trim, and doing it now is one tap. */
        if (prepared[0]) setEditing(prepared[0].id);
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : 'That photo could not be added.');
      } finally {
        setBusy(false);
        if (inputRef.current) inputRef.current.value = '';
      }
    },
    [onChange, photos],
  );

  const remove = (id: string) => {
    onChange(photos.filter((photo) => photo.id !== id));
    if (editing === id) setEditing(null);
  };

  const caption = (id: string, value: string) =>
    onChange(photos.map((photo) => (photo.id === id ? { ...photo, caption: value } : photo)));

  const replace = (next: SheetPhoto) => {
    onChange(photos.map((photo) => (photo.id === next.id ? next : photo)));
    setEditing(null);
  };

  const full = photos.length >= MAX_PHOTOS;
  const current = photos.find((photo) => photo.id === editing) ?? null;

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
            <div className="sheet-photo-frame" style={{ aspectRatio: String(aspectRatio(photo.aspect)) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.src} alt={photo.caption || 'Part photo'} style={cropStyle(photo.crop)} />
            </div>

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
                aria-label="Crop photo"
                title="Crop"
                className="sheet-photo-crop"
                onClick={() => setEditing(photo.id)}
              >
                <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
                  <path
                    d="M4.5 1v10.5H15M11.5 15V4.5H1"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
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

      {current && <CropEditor photo={current} onCancel={() => setEditing(null)} onApply={replace} />}
    </div>
  );
}
