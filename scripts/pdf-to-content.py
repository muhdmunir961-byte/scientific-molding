#!/usr/bin/env python3
"""Turn the owner's PDFs into content the portal can render as a web page.

WHY THIS EXISTS
───────────────
The library used to show each document in an <iframe> pointed at the PDF. On a
phone that is a PDF viewer inside a page: pinch-to-zoom, a toolbar, a download
button, and nothing the site can style. The brief was the opposite — the material
should be pasted into the portal and read as a page.

So the text is pulled out here, once, and committed as JSON beside the lessons.
The portal then renders headings, paragraphs and lists as HTML, in the portal's
own type, with no viewer and no PDF.

WHY STDLIB ONLY
───────────────
No pdftotext, no pypdf, no npm package. The project rule is that a dependency
needs a written reason, and a PDF text extractor is a few hundred lines of
zlib and string parsing against files that are already fixed and committed.
Adding a library to read six files that will not change is a worse trade.

WHAT IT HANDLES
───────────────
- FlateDecode content streams, including objects that live inside /ObjStm.
- ToUnicode CMaps (bfchar and bfrange) so an Identity-H font decodes to text
  rather than to its glyph numbers.
- A rudimentary layout pass: the text matrix decides where a line ends and
  where a wide horizontal jump means a space.
- A page that is one big JPEG (a scan) is reported as such, with the image
  written out beside the JSON so it can be shown as an <img>.

WHAT IT DOES NOT HANDLE
───────────────────────
- Tables. Cells come out as lines in reading order, not as a grid.
- Multi-column layouts. Columns are interleaved.
  Splitting a line into cells from the text matrix was tried and abandoned:
  without glyph advances the recorded x of a run goes stale, so a letter-spaced
  heading and a hyphenated word both split mid-word. A table row that reads as
  one long sentence is a smaller fault than a sentence cut in half.
- Text drawn as vector outlines. There is nothing to extract.
Those documents need their source file, not OCR of the finished PDF.

USAGE
─────
  python3 scripts/pdf-to-content.py <pdf> <slug> <out-dir>

Writes <out-dir>/<slug>.json, and <out-dir>/<slug>.jpg for a scanned page.
"""

import json
import re
import sys
import zlib
from pathlib import Path

# ─────────────────────────────────────────────────────────────── PDF objects


def inflate(body: bytes):
    start = body.find(b'stream')
    if start < 0:
        return None
    start += 6
    if body[start:start + 2] == b'\r\n':
        start += 2
    elif body[start:start + 1] in (b'\n', b'\r'):
        start += 1
    end = body.rfind(b'endstream')
    if end < 0:
        return None
    raw = body[start:end].rstrip(b'\r\n')
    try:
        return zlib.decompress(raw)
    except zlib.error:
        try:
            return zlib.decompressobj().decompress(raw)
        except zlib.error:
            return None


def load_objects(data: bytes):
    """Object number → body bytes, including objects packed in /ObjStm."""
    objects = {}
    for match in re.finditer(rb'(\d+)\s+(\d+)\s+obj\b', data):
        end = data.find(b'endobj', match.end())
        if end > 0:
            objects[int(match.group(1))] = data[match.end():end]

    for body in list(objects.values()):
        if b'/ObjStm' not in body:
            continue
        stream = inflate(body)
        if not stream:
            continue
        first = re.search(rb'/First\s+(\d+)', body)
        count = re.search(rb'/N\s+(\d+)', body)
        if not (first and count):
            continue
        first_at, total = int(first.group(1)), int(count.group(1))
        header = stream[:first_at].split()
        try:
            pairs = [
                (int(header[i]), int(header[i + 1]))
                for i in range(0, min(len(header), total * 2), 2)
            ]
        except (ValueError, IndexError):
            continue
        for index, (number, offset) in enumerate(pairs):
            end = pairs[index + 1][1] if index + 1 < len(pairs) else len(stream) - first_at
            objects.setdefault(number, stream[first_at + offset:first_at + end])

    return objects


# ──────────────────────────────────────────────────────────────── ToUnicode


def parse_cmap(stream: bytes):
    table = {}
    for block in re.findall(rb'beginbfchar(.*?)endbfchar', stream, re.S):
        for source, target in re.findall(rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', block):
            try:
                table[int(source, 16)] = bytes.fromhex(
                    target.decode()
                ).decode('utf-16-be', 'ignore')
            except (ValueError, UnicodeDecodeError):
                pass
    for block in re.findall(rb'beginbfrange(.*?)endbfrange', stream, re.S):
        for low, high, target in re.findall(
            rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', block
        ):
            try:
                low_i, high_i = int(low, 16), int(high, 16)
                base = int(target, 16)
            except ValueError:
                continue
            for code in range(low_i, min(high_i, low_i + 512) + 1):
                table[code] = chr(base + (code - low_i))
    return table


def font_maps(objects):
    """Resource name (/F1) → (unicode table, is_two_byte)."""
    by_object = {}
    for number, body in objects.items():
        if b'/ToUnicode' not in body:
            continue
        target = re.search(rb'/ToUnicode\s+(\d+)\s+0\s+R', body)
        if not target:
            continue
        stream_body = objects.get(int(target.group(1)))
        if not stream_body:
            continue
        stream = inflate(stream_body)
        if not stream:
            continue
        table = parse_cmap(stream)
        if table:
            by_object[number] = (table, any(code > 0xFF for code in table))

    names = {}
    for body in objects.values():
        if b'/Font' not in body:
            continue
        for name, reference in re.findall(rb'/(F\d+|[A-Za-z]+\d*)\s+(\d+)\s+0\s+R', body):
            entry = by_object.get(int(reference))
            if entry:
                names.setdefault(name, entry)
    return names


# ──────────────────────────────────────────────────────────────── content


ESCAPES = {
    b'n': b'\n', b'r': b'\r', b't': b'\t', b'b': b'\b',
    b'f': b'\f', b'(': b'(', b')': b')', b'\\': b'\\',
}


def read_string(buffer, index):
    out = bytearray()
    depth = 1
    while index < len(buffer):
        char = buffer[index:index + 1]
        if char == b'\\':
            nxt = buffer[index + 1:index + 2]
            if nxt in ESCAPES:
                out += ESCAPES[nxt]
                index += 2
                continue
            if nxt.isdigit():
                digits = b''
                cursor = index + 1
                while (
                    cursor < len(buffer)
                    and len(digits) < 3
                    and buffer[cursor:cursor + 1].isdigit()
                ):
                    digits += buffer[cursor:cursor + 1]
                    cursor += 1
                out.append(int(digits, 8) & 0xFF)
                index = cursor
                continue
            index += 2
            continue
        if char == b'(':
            depth += 1
            out += char
            index += 1
            continue
        if char == b')':
            depth -= 1
            if depth == 0:
                return bytes(out), index + 1
            out += char
            index += 1
            continue
        out += char
        index += 1
    return bytes(out), index


def decode(raw: bytes, font):
    """(text, mapped). Unmapped means the bytes are glyph numbers, not letters."""
    if font:
        table, wide = font
        if wide:
            return ''.join(
                table.get((raw[i] << 8) | raw[i + 1], '')
                for i in range(0, len(raw) - 1, 2)
            ), True
        return ''.join(
            table.get(byte, bytes([byte]).decode('latin-1')) for byte in raw
        ), True
    return raw.decode('cp1252', 'replace'), False


NUMBER = re.compile(rb'-?\d+\.?\d*')


def page_lines(stream: bytes, fonts):
    lines = []
    current = []
    x = y = 0.0
    leading = 0.0
    size = 12.0
    font = None
    last_x = last_y = None

    def finish():
        text = ''.join(current).rstrip()
        if text.strip():
            lines.append(text.strip())
        current.clear()

    index = 0
    while index < len(stream):
        char = stream[index:index + 1]

        if char == b'/':
            match = re.match(rb'/([A-Za-z0-9]+)\s+([\d.]+)\s+Tf', stream[index:])
            if match:
                font = fonts.get(match.group(1))
                size = float(match.group(2))
                index += match.end()
                continue

        if char == b'(':
            raw, index = read_string(stream, index + 1)
            if last_x is not None and abs(last_y - y) < 2 and abs(x - last_x) > size * 0.18:
                current.append(' ')
            text, mapped = decode(raw, font)
            # A font with no ToUnicode and codes above ASCII is a symbol or icon
            # font. Keeping it would print the glyph numbers as letters.
            if mapped or all(ord(ch) < 127 for ch in text):
                current.append(text)
            last_x, last_y = x, y
            continue

        if char == b'<' and stream[index:index + 2] != b'<<':
            close = stream.find(b'>', index)
            if close > index:
                hexdigits = re.sub(rb'[^0-9A-Fa-f]', b'', stream[index + 1:close])
                if len(hexdigits) % 2:
                    hexdigits += b'0'
                try:
                    raw = bytes.fromhex(hexdigits.decode())
                except ValueError:
                    raw = b''
                if last_x is not None and abs(last_y - y) < 2 and abs(x - last_x) > size * 0.18:
                    current.append(' ')
                text, mapped = decode(raw, font)
                if mapped or all(ord(ch) < 127 for ch in text):
                    current.append(text)
                last_x, last_y = x, y
                index = close + 1
                continue

        move = re.match(rb'([-\d.\s]+)\s+(Td|TD|Tm|TL)\b', stream[index:index + 80])
        if move:
            numbers = [float(n) for n in NUMBER.findall(move.group(1))]
            operator = move.group(2)
            if operator == b'Td' and len(numbers) >= 2:
                if abs(numbers[1]) > 0.5:
                    finish()
                    last_x = None
                x += numbers[0]
                y += numbers[1]
            elif operator == b'TD' and len(numbers) >= 2:
                leading = -numbers[1]
                finish()
                last_x = None
                x += numbers[0]
                y += numbers[1]
            elif operator == b'Tm' and len(numbers) >= 6:
                next_x, next_y = numbers[4], numbers[5]
                if last_y is not None and abs(next_y - last_y) > 1.5:
                    finish()
                elif abs(next_y - y) > 1.5:
                    finish()
                x, y = next_x, next_y
                last_x = None
            elif operator == b'TL' and numbers:
                leading = numbers[0]
            index += move.end()
            continue

        if stream[index:index + 2] == b'T*':
            finish()
            y -= leading or size * 1.2
            last_x = None
            index += 2
            continue

        if char in (b"'", b'"'):
            finish()
            index += 1
            continue

        index += 1

    finish()
    return lines


def scanned_image(objects):
    """The JPEG inside a PDF that is one full-page scan, if that is what it is."""
    for body in objects.values():
        if b'/DCTDecode' not in body:
            continue
        start = body.find(b'stream')
        if start < 0:
            continue
        start += 6
        if body[start:start + 2] == b'\r\n':
            start += 2
        elif body[start:start + 1] in (b'\n', b'\r'):
            start += 1
        end = body.rfind(b'endstream')
        if end > start:
            return body[start:end].rstrip(b'\r\n')
    return None


# ─────────────────────────────────────────────────────────── block making

CAPS = re.compile(r'^[A-Z0-9][A-Z0-9\s&/.,:\'’()\-–—|]+$')
NUM = re.compile(r'^(\d{2})\s+(.+)$')
BULLET = re.compile(r'^\s*[•·▪]\s*(.+)$')


def looks_like_heading(line: str):
    letters = [ch for ch in line if ch.isalpha()]
    if len(letters) < 4:
        return False
    if not CAPS.match(line.strip()):
        return False
    return len(line) <= 90


def blocks_for(pages):
    """Turn page lines into typed blocks, dropping repeated running headers."""
    counts = {}
    for lines in pages:
        for text in lines:
            counts[text] = counts.get(text, 0) + 1
    repeated = {
        line for line, times in counts.items()
        if times > 1 and (len(line) > 24)  # a running header, not a short label
    }

    blocks = []
    for number, lines in enumerate(pages, start=1):
        blocks.append({'type': 'page', 'text': str(number)})
        for raw_line in lines:
            # Some streams prefix a bullet with a NUL from a symbol-font glyph
            # that carried no ToUnicode entry; strip control characters first.
            line = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', raw_line).strip()
            # A font whose own ToUnicode map is wrong leaves a few high
            # characters glued to the end of a sentence. They only ever trail
            # ASCII punctuation, so that is where they are removed from.
            line = re.sub(
                r'(?<=[.!?:;])\s*[A-Za-z\u0080-\u00ff]{0,4}[\u0080-\u00ff]{1,4}$', '', line
            ).strip()
            if line in repeated:
                continue
            # A running header that carries the page number is not repeated
            # verbatim, so it is caught by shape instead.
            if re.search(r'\bPAGE\s+\d+\b', line, re.I) and len(line) < 110:
                continue
            if not line:
                continue
            bullet = BULLET.match(line)
            if bullet:
                blocks.append({'type': 'li', 'text': bullet.group(1).strip()})
                continue
            numbered = NUM.match(line)
            if numbered and len(line) > 12:
                blocks.append({'type': 'num', 'text': line.strip()})
                continue
            if looks_like_heading(line):
                blocks.append({'type': 'h2', 'text': line.strip().rstrip('.')})
                continue
            blocks.append({'type': 'p', 'text': line.strip()})

    # Merge a paragraph that was split by a line break mid-sentence.
    merged = []
    for block in blocks:
        previous = merged[-1] if merged else None
        if (
            block['type'] == 'p'
            and previous
            and previous['type'] == 'p'
            and previous['text'][-1:] not in '.!?:;"”'
            and block['text'][:1].islower()
        ):
            previous['text'] += ' ' + block['text']
            continue
        merged.append(block)
    return merged


def convert(pdf_path, slug, out_dir):
    data = Path(pdf_path).read_bytes()
    objects = load_objects(data)
    fonts = font_maps(objects)

    pages = []
    for number in sorted(objects):
        body = objects[number]
        if b'stream' not in body:
            continue
        stream = inflate(body)
        if not stream or b'BT' not in stream:
            continue
        lines = page_lines(stream, fonts)
        if lines:
            pages.append(lines)

    result = {'slug': slug, 'pages': len(pages)}
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)

    if pages:
        result['blocks'] = blocks_for(pages)
    else:
        image = scanned_image(objects)
        if not image:
            raise SystemExit(
                f'{slug}: no text and no page image. This PDF needs its source file.'
            )
        image_path = out / f'{slug}.jpg'
        image_path.write_bytes(image)
        result['image'] = image_path.name
        result['blocks'] = []
        print(f'{slug}: scanned page -> {image_path.name} ({len(image)} bytes)')

    (out / f'{slug}.json').write_text(
        json.dumps(result, ensure_ascii=False, indent=1), encoding='utf-8'
    )
    print(
        f'{slug}: {result["pages"]} pages, {len(result["blocks"])} blocks -> '
        f'{out / (slug + ".json")}'
    )


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    convert(sys.argv[1], sys.argv[2], sys.argv[3])
