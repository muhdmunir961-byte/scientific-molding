'use client';

/**
 * The difficulty picker — our own list, not the browser's.
 *
 * ════════════════════════════════════════════════════════════════════════
 *  WHY NOT A `<select>`
 *
 *  A native `<select>` renders its popup with the operating system's own
 *  styling: on Android it is a full-screen white sheet with a blue ripple, on
 *  Windows a grey list with a scrollbar, on macOS a translucent menu. None of
 *  those are this product. The trainer's own screenshot of the old calculator
 *  is exactly this failure — a grey dropdown from a different design language
 *  sitting in the middle of a branded sheet.
 *
 *  A `<select>` also cannot show what the options mean. The five classes differ
 *  by a factor and by the kind of part they suit, and that second column is the
 *  whole reason to pick one; a native option row can only hold one string.
 *
 *  ── What this is instead ────────────────────────────────────────────────
 *  A button that owns a listbox, with the full ARIA keyboard contract:
 *  ArrowUp/ArrowDown to move, Home/End, Enter/Space to commit, Escape to close
 *  and return focus, Tab to close. It is a real listbox, not a div with a click
 *  handler, because a member using a screen reader has to be able to choose a
 *  difficulty as easily as anyone else.
 *
 *  The list is rendered in the flow of the page rather than in a portal, so it
 *  cannot be clipped by a scrolling ancestor and needs no position maths. It
 *  pushes the fields below it down while open, which is a small price and is
 *  also the honest layout: nothing is hidden behind anything.
 * ════════════════════════════════════════════════════════════════════════
 */

import { useEffect, useId, useRef, useState } from 'react';

import { DIFFICULTY_CLASSES, type DifficultyClass } from '@/lib/portal/clamp';

export default function DifficultyPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() =>
    Math.max(0, DIFFICULTY_CLASSES.findIndex((entry) => entry.label === value)),
  );

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const id = useId();

  const selected = DIFFICULTY_CLASSES.find((entry) => entry.label === value) ?? DIFFICULTY_CLASSES[2]!;

  /* Opening always starts from the current choice, not from wherever the
     pointer was last time — otherwise reopening the list lands on a row the
     member did not pick. */
  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, DIFFICULTY_CLASSES.findIndex((entry) => entry.label === value)));
  }, [open, value]);

  /* Keep the active row in view when the list is scrolled by the keyboard. */
  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const commit = (entry: DifficultyClass) => {
    onChange(entry.label);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) setOpen(true);
        else setActive((index) => Math.min(index + 1, DIFFICULTY_CLASSES.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!open) setOpen(true);
        else setActive((index) => Math.max(index - 1, 0));
        break;
      case 'Home':
        if (open) {
          event.preventDefault();
          setActive(0);
        }
        break;
      case 'End':
        if (open) {
          event.preventDefault();
          setActive(DIFFICULTY_CLASSES.length - 1);
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (open) {
          const entry = DIFFICULTY_CLASSES[active];
          if (entry) commit(entry);
        } else {
          setOpen(true);
        }
        break;
      case 'Escape':
        if (open) {
          event.preventDefault();
          setOpen(false);
          buttonRef.current?.focus();
        }
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
        break;
    }
  };

  return (
    <div className="key-row key-row-select">
      <span className="key-row-label" id={`${id}-label`}>
        Class
      </span>

      <div className="diff-picker">
        <button
          ref={buttonRef}
          type="button"
          id="difficulty-trigger"
          className="diff-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${id}-label difficulty-trigger`}
          data-open={open}
          onClick={() => setOpen((current) => !current)}
          onKeyDown={onKeyDown}
        >
          <span className="diff-trigger-body">
            <span className="diff-trigger-label">{selected.label}</span>
            <span className="diff-trigger-meta">
              {selected.factor} ton/in² · {Math.round(selected.pressureBar)} bar
            </span>
          </span>
          <span className="diff-trigger-caret" aria-hidden="true">
            <svg viewBox="0 0 12 8" width="10" height="7" focusable="false">
              <path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>

        {open && (
          <ul
            ref={listRef}
            className="diff-menu"
            role="listbox"
            aria-labelledby={`${id}-label`}
            tabIndex={-1}
            onKeyDown={onKeyDown}
          >
            {DIFFICULTY_CLASSES.map((entry, index) => (
              <li
                key={entry.label}
                role="option"
                data-index={index}
                aria-selected={entry.label === value}
                data-active={index === active}
                className="diff-option"
                onMouseEnter={() => setActive(index)}
                onClick={() => commit(entry)}
              >
                <span className="diff-option-head">
                  <span className="diff-option-name">{entry.label}</span>
                  <span className="diff-option-factor">{entry.factor} ton/in²</span>
                </span>
                <span className="diff-option-use">{entry.typicalUse}</span>
                <span className="diff-option-pressure">{Math.round(entry.pressureBar)} bar</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
