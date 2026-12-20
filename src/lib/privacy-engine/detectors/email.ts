/**
 * Email occurrence detector (P0).
 *
 * Practical regex — not a full RFC 5322 validator:
 *
 *   local  : one or more of [A-Za-z0-9._%+-]
 *   domain : dot-separated labels of [A-Za-z0-9-] plus a final
 *            top-level label of at least two letters
 *
 * Because the match must end with `.<letters>{2,}`, trailing sentence
 * punctuation (`.`, `,`, `;`, `)`, `!`) is never part of the value.
 * A light plausibility filter rejects dot-runs and leading/trailing dots
 * in the local part and dot-runs or hyphen-edge labels in the domain.
 */

import type { SensitiveFinding } from '../types';

const EMAIL_SOURCE = '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}';

/** True when the candidate is structurally plausible enough to report. */
function isPlausibleEmail(candidate: string): boolean {
  const at = candidate.lastIndexOf('@');
  if (at <= 0) return false;
  const local = candidate.slice(0, at);
  const domain = candidate.slice(at + 1);

  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (domain.includes('..') || domain.startsWith('-') || domain.endsWith('-')) return false;

  const labels = domain.split('.');
  return labels.every((label) => label.length > 0 && !label.startsWith('-') && !label.endsWith('-'));
}

/**
 * Returns every email occurrence in `text` with exact UTF-16 offsets.
 * Findings are ordered by ascending start offset and never overlap.
 */
export function detectEmails(text: string): SensitiveFinding[] {
  const findings: SensitiveFinding[] = [];
  const pattern = new RegExp(EMAIL_SOURCE, 'g');

  let match = pattern.exec(text);
  while (match !== null) {
    const value = match[0];
    if (isPlausibleEmail(value)) {
      const start = match.index;
      findings.push({
        id: `EMAIL_${start}`,
        category: 'EMAIL',
        value,
        start,
        end: start + value.length,
        detector: 'REGEX',
      });
    } else {
      // Rejected candidate: restart just after its first character so a
      // shorter, plausible match starting inside it can still be found.
      pattern.lastIndex = match.index + 1;
    }
    match = pattern.exec(text);
  }

  return findings;
}
