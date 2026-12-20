/**
 * `scanText` — the P0 entry point that detects email and phone occurrences
 * in a document string.
 *
 * Pure and deterministic: same input always produces the same findings,
 * ids, offsets and counts. No network, storage, logging or side effects.
 */

import type { ScanResult, SensitiveFinding } from './types';
import { detectEmails } from './detectors/email';
import { detectPhones } from './detectors/phone';
import {
  assertScannableInput,
  countOccurrences,
  SCAN_WARNINGS,
  sortFindings,
} from './validate';

function overlaps(a: SensitiveFinding, b: SensitiveFinding): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Merges email and phone candidates into one sorted, non-overlapping list.
 * Email findings take precedence: a phone candidate that overlaps any email
 * finding is dropped (e.g. `9876543210@example.com` is one EMAIL finding).
 */
function mergeFindings(
  emails: readonly SensitiveFinding[],
  phones: readonly SensitiveFinding[],
): SensitiveFinding[] {
  const merged: SensitiveFinding[] = [...emails];
  for (const phone of phones) {
    if (!emails.some((email) => overlaps(email, phone))) {
      merged.push(phone);
    }
  }
  return sortFindings(merged);
}

/**
 * Scans `input` for email addresses and phone numbers.
 *
 * Throws `PrivacyEngineError` with `EMPTY_INPUT` for missing/blank text and
 * `INPUT_TOO_LARGE` when the text exceeds `MAX_INPUT_LENGTH`.
 */
export function scanText(input: string): ScanResult {
  assertScannableInput(input);

  const emails = detectEmails(input);
  const phones = detectPhones(input);
  const findings = mergeFindings(emails, phones);

  return {
    sourceText: input,
    findings,
    counts: countOccurrences(findings),
    warnings: [...SCAN_WARNINGS],
  };
}
