/**
 * Xref repair pre-pass for the PDF redaction workflow (pure TypeScript, no
 * dependencies, runs locally in the browser — no document content ever leaves
 * the device or gets logged).
 *
 * Some real-world PDFs carry a damaged or out-of-date cross-reference table
 * (incrementally updated files whose xref offsets drift into stream data).
 * pdf-lib loads such files with `throwOnInvalidObject: false` and silently
 * DROPS the objects it cannot resolve, which later produces structurally
 * empty pages in the redacted output. pdf.js and pypdf instead reconstruct
 * the object table by scanning for `N G obj` headers — this module does the
 * same classic recovery on raw bytes.
 *
 * `repairPdfBytes` returns the input unchanged when the file already has a
 * parseable xref whose entries actually point at object headers, and returns
 * a rebuilt file (fresh classic xref + trailer) when it does not. If no
 * catalog object can be located, the input is returned unchanged so callers
 * keep their existing fallback behaviour. It never throws for damaged input.
 */

interface ScannedObject {
  objNum: number;
  gen: number;
  /** Offset of the `N G obj` header. */
  headerOffset: number;
  /** Offset just past the closing `endobj` keyword. */
  endOffset: number;
}

interface ObjectEnd {
  endOffset: number;
  /** Data range when the object contains a stream; -1 otherwise. */
  streamDataStart: number;
  streamDataEnd: number;
}

const MAX_OBJECTS = 5_000;
const MAX_TIME_MS = 5_000;
/** A single object body may not be larger than this (damaged-file guard). */
const MAX_OBJECT_SPAN = 50 * 1024 * 1024;
/** How many leading xref entries must validate in the fast path. */
const FAST_PATH_ENTRY_CHECKS = 8;

function isWhitespace(charCode: number): boolean {
  return charCode === 32 || charCode === 9 || charCode === 10 || charCode === 13 || charCode === 12 || charCode === 0;
}

function isDigit(charCode: number): boolean {
  return charCode >= 48 && charCode <= 57;
}

/**
 * Decode bytes 1:1 into a string so string indexes equal byte offsets.
 * "windows-1252" maps every byte to exactly one code point ≤ U+00FF, so
 * `charCodeAt` returns the original byte value.
 */
function decodeLatin1(bytes: Uint8Array): string {
  return new TextDecoder("windows-1252").decode(bytes);
}

/**
 * True when `bytes` already has a final `startxref` whose classic xref table
 * lists offsets that really point at the declared object headers. This is a
 * byte-level check (stronger than "some reader might reconstruct it"), so a
 * valid file passes through untouched.
 */
function looksWellFormed(latin: string): boolean {
  const startxref = latin.lastIndexOf("startxref");
  if (startxref < 0) return false;
  let pos = startxref + "startxref".length;
  while (pos < latin.length && isWhitespace(latin.charCodeAt(pos))) pos += 1;
  let offset = 0;
  let digits = 0;
  while (pos < latin.length && isDigit(latin.charCodeAt(pos))) {
    offset = offset * 10 + (latin.charCodeAt(pos) - 48);
    pos += 1;
    digits += 1;
  }
  if (digits === 0 || digits > 12 || offset <= 0 || offset + 4 > latin.length) return false;
  if (!latin.startsWith("xref", offset)) return false;

  // Parse `xref` followed by one or more `first count` subsections and check
  // the first FAST_PATH_ENTRY_CHECKS in-use entries overall.
  pos = offset + 4;
  let checked = 0;
  let subsections = 0;
  while (subsections < 4096) {
    while (pos < latin.length && isWhitespace(latin.charCodeAt(pos))) pos += 1;
    let first = 0;
    let count = 0;
    let sawNumber = false;
    while (pos < latin.length && isDigit(latin.charCodeAt(pos))) {
      first = first * 10 + (latin.charCodeAt(pos) - 48);
      pos += 1;
      sawNumber = true;
    }
    if (!sawNumber) break;
    while (pos < latin.length && isWhitespace(latin.charCodeAt(pos))) pos += 1;
    while (pos < latin.length && isDigit(latin.charCodeAt(pos))) {
      count = count * 10 + (latin.charCodeAt(pos) - 48);
      pos += 1;
    }
    if (count <= 0 || count > 1_000_000) break;
    subsections += 1;
    // Skip the EOL after `count` — entries start on the next byte. Without
    // this, entryOffset lands on the newline and every valid file would be
    // rejected by the fast path (and pointlessly rebuilt).
    while (pos < latin.length && isWhitespace(latin.charCodeAt(pos))) pos += 1;
    // Each classic entry is exactly 20 bytes: NNNNNNNNNN GGGGG t eol eol.
    for (let i = 0; i < count && checked < FAST_PATH_ENTRY_CHECKS; i += 1) {
      const entryOffset = pos + i * 20;
      if (entryOffset + 20 > latin.length) return false;
      const type = latin.charCodeAt(entryOffset + 17);
      if (type === 102 /* f */) continue; // free entries are fine
      if (type !== 110 /* n */) return false;
      const target = Number.parseInt(latin.slice(entryOffset, entryOffset + 10), 10);
      const objNum = first + i;
      if (!Number.isFinite(target) || target <= 0 || target >= latin.length) return false;
      // The xref offset must point at "<objNum> <gen> obj".
      const header = latin.slice(target, target + 40);
      if (!new RegExp(`^${objNum}\\s+\\d{1,10}\\s+obj\\b`).test(header)) return false;
      checked += 1;
    }
    pos += count * 20;
    // A trailer must follow the last subsection.
    while (pos < latin.length && isWhitespace(latin.charCodeAt(pos))) pos += 1;
    if (latin.startsWith("trailer", pos) || latin.startsWith("startxref", pos)) break;
    if (latin.startsWith("xref", pos)) continue; // another section (hybrid files)
    return false;
  }
  return checked >= 1;
}

/**
 * Find the token `word` starting at or after `from`, requiring that it is not
 * preceded by an alphanumeric character (so `endstream` never matches a search
 * for `stream`).
 */
function findKeyword(latin: string, word: string, from: number, limit: number): number {
  let idx = from;
  while (idx >= 0 && idx < limit) {
    idx = latin.indexOf(word, idx);
    if (idx < 0 || idx >= limit) return -1;
    if (idx > 0) {
      const prev = latin.charCodeAt(idx - 1);
      if ((prev >= 97 && prev <= 122) || (prev >= 65 && prev <= 90) || isDigit(prev)) {
        idx += word.length;
        continue;
      }
    }
    return idx;
  }
  return -1;
}

/** Skip the EOL that terminates a `stream` keyword per PDF spec (CRLF or LF, tolerating a lone CR). */
function skipStreamEol(latin: string, pos: number): number {
  if (latin.charCodeAt(pos) === 13 && latin.charCodeAt(pos + 1) === 10) return pos + 2;
  if (latin.charCodeAt(pos) === 10 || latin.charCodeAt(pos) === 13) return pos + 1;
  return pos;
}

/**
 * Locate the end of one object starting at its `N G obj` header. Stream
 * objects are resolved via a verifiable `/Length` when possible, otherwise by
 * finding an `endstream` that is directly followed by `endobj`.
 */
function findObjectEnd(latin: string, headerOffset: number, objStart: number): ObjectEnd | null {
  const spanLimit = Math.min(latin.length, headerOffset + MAX_OBJECT_SPAN);
  const pos = objStart;
  // First: is this a stream object? Look for the earliest `endobj`/`stream`
  // within the dictionary region.
  const endobjIdx = findKeyword(latin, "endobj", pos, spanLimit);
  const streamIdx = findKeyword(latin, "stream", pos, spanLimit);
  if (streamIdx < 0 || (endobjIdx >= 0 && endobjIdx < streamIdx)) {
    if (endobjIdx < 0) return null;
    return { endOffset: endobjIdx + 6, streamDataStart: -1, streamDataEnd: -1 };
  }

  // Stream object: determine where the data really ends.
  const dataStart = skipStreamEol(latin, streamIdx + 6);
  const dictText = latin.slice(headerOffset, streamIdx);
  const lengthMatch = /\/Length\s+(\d{1,12})(?![\d.])/.exec(dictText);
  let dataEnd = -1;
  if (lengthMatch) {
    const length = Number.parseInt(lengthMatch[1], 10);
    if (
      Number.isFinite(length) &&
      dataStart + length + 9 <= latin.length &&
      latin.startsWith("endstream", dataStart + length)
    ) {
      dataEnd = dataStart + length;
    }
  }
  if (dataEnd < 0) {
    // Fallback: an `endstream` immediately followed by `endobj`.
    let idx = dataStart;
    while (idx >= 0 && idx < spanLimit) {
      idx = latin.indexOf("endstream", idx);
      if (idx < 0 || idx >= spanLimit) break;
      let after = idx + 9;
      while (after < latin.length && isWhitespace(latin.charCodeAt(after))) after += 1;
      if (latin.startsWith("endobj", after)) {
        dataEnd = idx;
        break;
      }
      idx += 9;
    }
    if (dataEnd < 0) {
      // Last resort: first `endstream` in range.
      dataEnd = findKeyword(latin, "endstream", dataStart, spanLimit);
      if (dataEnd < 0) return null;
    }
  }

  // After the stream data there must be a closing `endobj`.
  const closing = findKeyword(latin, "endobj", dataEnd + 9, spanLimit);
  if (closing < 0) return null;
  return {
    endOffset: closing + 6,
    streamDataStart: dataStart,
    streamDataEnd: dataEnd,
  };
}

/**
 * Scan the raw file for top-level object headers, skipping anything that lies
 * inside an already-identified stream (so binary stream contents never create
 * phantom objects). The most recent definition of an object number wins.
 */
function scanObjects(latin: string): Map<number, ScannedObject> {
  const objectRe = /(?:^|[\s>\r\n])(\d{1,10})\s+(\d{1,10})\s+obj\b/g;
  const streamRanges: Array<{ start: number; end: number }> = [];
  const found = new Map<number, ScannedObject>();
  const startedAt = Date.now();
  let scanned = 0;

  let match: RegExpExecArray | null;
  while ((match = objectRe.exec(latin)) !== null) {
    if (scanned >= MAX_OBJECTS || Date.now() - startedAt > MAX_TIME_MS) break;
    const digitStart = match.index + match[0].indexOf(match[1]);
    const objNum = Number.parseInt(match[1], 10);
    if (objNum === 0) continue; // object 0 is the reserved free head
    // Skip matches inside a previously found stream's data.
    let insideStream = false;
    for (let i = streamRanges.length - 1; i >= 0; i -= 1) {
      const range = streamRanges[i];
      if (range.end <= digitStart) break; // earlier ranges end even sooner
      if (digitStart >= range.start && digitStart < range.end) {
        insideStream = true;
        break;
      }
    }
    if (insideStream) continue;

    // Position just past the `obj` keyword of this header.
    const objKeywordEnd = digitStart + match[1].length + 1 + match[2].length + 1 + 3;
    const resolved = findObjectEnd(latin, digitStart, objKeywordEnd);
    if (!resolved) continue; // no closing endobj within limits — unusable
    const gen = Number.parseInt(match[2], 10);
    scanned += 1;
    if (resolved.streamDataStart >= 0) {
      streamRanges.push({ start: resolved.streamDataStart, end: resolved.streamDataEnd });
    }
    const previous = found.get(objNum);
    if (!previous || resolved.endOffset > previous.endOffset) {
      found.set(objNum, { objNum, gen, headerOffset: digitStart, endOffset: resolved.endOffset });
    }
  }
  return found;
}

/** True when the object's body declares `/Type /Catalog` (any whitespace style). */
function isCatalog(latin: string, entry: ScannedObject): boolean {
  return /\/Type\s*\/Catalog/.test(latin.slice(entry.headerOffset, Math.min(entry.endOffset, entry.headerOffset + 4096)));
}

/** Write an ASCII string as bytes (input is guaranteed 7-bit here). */
function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

/**
 * Rebuild the PDF: header, every found object byte-for-byte in file order,
 * then a fresh classic xref table and a minimal trailer pointing at the
 * catalog. The old (broken) xref/startxref/trailer sections are dropped.
 */
function rebuildPdf(bytes: Uint8Array, latin: string, objects: Map<number, ScannedObject>, catalog: ScannedObject): Uint8Array | null {
  const winners = [...objects.values()].sort((a, b) => a.headerOffset - b.headerOffset);
  const maxObjNum = Math.max(...winners.map((entry) => entry.objNum));
  if (!Number.isSafeInteger(maxObjNum) || maxObjNum > 8_388_607) return null;

  const chunks: Uint8Array[] = [];
  let offset = 0;
  const push = (chunk: Uint8Array) => {
    chunks.push(chunk);
    offset += chunk.length;
  };

  push(asciiBytes("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n"));

  const offsetsByObjNum = new Map<number, number>();
  for (const entry of winners) {
    offsetsByObjNum.set(entry.objNum, offset);
    push(bytes.subarray(entry.headerOffset, entry.endOffset));
    push(asciiBytes("\n"));
  }

  const xrefOffset = offset;
  const size = maxObjNum + 1;
  let xrefText = `xref\n0 ${size}\n`;
  for (let objNum = 0; objNum <= maxObjNum; objNum += 1) {
    const entry = objects.get(objNum);
    if (objNum === 0 || entry === undefined) {
      xrefText += "0000000000 65535 f\r\n";
      continue;
    }
    xrefText += `${String(offsetsByObjNum.get(objNum)).padStart(10, "0")} ${String(entry.gen).padStart(5, "0")} n\r\n`;
  }
  push(asciiBytes(xrefText));
  push(
    asciiBytes(
      `trailer\n<< /Size ${size} /Root ${catalog.objNum} ${catalog.gen} R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    )
  );

  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

/**
 * Repair a possibly damaged PDF's cross-reference table.
 *
 * - Valid file (final xref entries really point at object headers): returned
 *   unchanged.
 * - Damaged file: rebuilt from the object headers found by scanning the raw
 *   bytes, with a fresh classic xref table and minimal trailer.
 * - Unrecoverable (no catalog found, no objects, budget exhausted): the
 *   original bytes are returned unchanged so callers keep existing fallbacks.
 */
export function repairPdfBytes(bytes: Uint8Array): Uint8Array {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 16) return bytes;
  try {
    const latin = decodeLatin1(bytes);
    if (looksWellFormed(latin)) return bytes;

    const objects = scanObjects(latin);
    if (objects.size < 2) return bytes;

    let catalog: ScannedObject | null = null;
    for (const entry of objects.values()) {
      if (isCatalog(latin, entry)) {
        // Prefer the newest definition when several objects claim /Catalog.
        if (!catalog || entry.endOffset > catalog.endOffset) catalog = entry;
      }
    }
    if (!catalog) return bytes;

    const rebuilt = rebuildPdf(bytes, latin, objects, catalog);
    return rebuilt ?? bytes;
  } catch {
    // Never let a repair failure break loading — fall back to the input.
    return bytes;
  }
}
