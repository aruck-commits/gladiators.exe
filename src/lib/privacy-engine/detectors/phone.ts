/**
 * Phone occurrence detector (P0) — conservative, India-focused heuristics.
 *
 * Candidate pattern (documented limitations below):
 *
 *   optional prefix : `+91`, `91`, `0091` or `0`
 *   separators       : single space, hyphen or dot between digits
 *   national number  : exactly 10 digits, written as one run or grouped
 *   boundaries       : the token must not be glued to letters, digits or
 *                      underscores, must not be a fragment of a
 *                      decimal/ID-like `123.456` sequence, and must sit
 *                      next to plausible surrounding characters
 *                      (whitespace, brackets, `@`, sentence punctuation)
 *
 * Heuristic rules applied after the regex match:
 *   1. exactly 10 national digits after any prefix;
 *   2. the first national digit is 6-9 (Indian mobile range), which is
 *      what keeps dates (`12/05/1990`, `1990-05-12`), years, invoice and
 *      order-ID sequences (`12345-67890`, `AB1234567890`) and other long
 *      digit runs out of the results;
 *   3. safe left/right character boundaries.
 *
 * Known limitations (by design, P0):
 *   - Landline/STD-code numbers (e.g. `011 23456789`) are NOT detected.
 *   - Non-Indian numbers, short codes and vanity numbers are NOT detected.
 *   - Numbers using `/` or other separators are NOT detected.
 *   - False positives are possible; every finding must be user-reviewed.
 */

import type { SensitiveFinding } from '../types';

const PHONE_SOURCE =
  '(?:(\\+?91|0091|0)[\\s.-]*)?\\d(?:[\\s.-]?\\d){9}';

/**
 * Boundary heuristics: the token must not be glued to word characters or
 * digits, must not be a fragment of a decimal/ID-like `123.456` sequence,
 * and must sit next to characters that plausibly surround a phone number.
 */
function isSafeBefore(text: string, start: number): boolean {
  if (start === 0) return true;
  const prev = text[start - 1];
  if (/\s/.test(prev)) return true;
  if (prev === '(') {
    // `(` is fine unless it is glued to a word: `Ticket(9876543210)`.
    return start < 2 || !/[\w]/.test(text[start - 2]);
  }
  return false;
}

function isSafeAfter(text: string, end: number): boolean {
  if (end >= text.length) return true;
  const next = text[end];
  if (/\s/.test(next)) return true;
  if (next === ')' || next === ',' || next === ';' || next === '!' || next === '@') return true;
  if (next === '.') {
    // A trailing sentence period is fine; `.` followed by a digit is an
    // ID/decimal fragment, not a sentence end.
    return end + 1 >= text.length || !/\d/.test(text[end + 1]);
  }
  return false;
}

/** First digit of the national (significant) number, after any prefix. */
function firstNationalDigit(matched: string, prefix: string): string {
  const afterPrefix = prefix.length > 0 ? matched.slice(prefix.length) : matched;
  const digits = afterPrefix.replace(/^[^\d]+/, '');
  return digits.charAt(0);
}

function isIndianMobileForm(matched: string, prefix: string): boolean {
  const first = firstNationalDigit(matched, prefix);
  return first >= '6' && first <= '9';
}

/**
 * Returns every phone occurrence in `text` with exact UTF-16 offsets.
 * Findings are ordered by ascending start offset and never overlap.
 */
export function detectPhones(text: string): SensitiveFinding[] {
  const findings: SensitiveFinding[] = [];
  const pattern = new RegExp(PHONE_SOURCE, 'g');

  let match = pattern.exec(text);
  while (match !== null) {
    const start = match.index;
    const value = match[0];
    const prefix = match[1] ?? '';

    if (
      isIndianMobileForm(value, prefix) &&
      isSafeBefore(text, start) &&
      isSafeAfter(text, start + value.length)
    ) {
      findings.push({
        id: `PHONE_${start}`,
        category: 'PHONE',
        value,
        start,
        end: start + value.length,
        detector: 'REGEX',
      });
    } else {
      // Rejected candidate: restart just after its first character so a
      // valid number starting inside it can still be found.
      pattern.lastIndex = start + 1;
    }
    match = pattern.exec(text);
  }

  return findings;
}
