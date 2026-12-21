/**
 * `scanText` — the P0 entry point that detects email and phone occurrences
 * in a document string.
 *
 * Pure and deterministic: same input always produces the same findings,
 * ids, offsets and counts. No network, storage, logging or side effects.
 */

import { PrivacyEngineError } from './types';
import type { CustomPrivacyRule, PrivacyScanOptions, ScanResult, SensitiveFinding } from './types';
import { detectEmails } from './detectors/email';
import { detectPhones } from './detectors/phone';
import { detectAdvanced } from './detectors/advanced';
import {
  assertScannableInput,
  countOccurrences,
  SCAN_WARNINGS,
  sortFindings,
} from './validate';

function overlaps(a: SensitiveFinding, b: SensitiveFinding): boolean {
  return a.start < b.end && b.start < a.end;
}

const DETECTION_PRIORITY: Record<string, number> = {
  EMAIL: 100,
  PHONE: 95,
  IFSC: 90,
  PAN: 90,
  JWT: 90,
  API_KEY: 90,
  PASSWORD: 90,
  UPI: 88,
  AADHAAR: 88,
  PASSPORT: 86,
  BANK_ACCOUNT: 84,
  CREDENTIAL: 84,
  ADDRESS: 80,
  NAME: 60,
  CUSTOM_KEYWORD: 70,
  CUSTOM_PHRASE: 70,
};

function validateCustomRules(rules: readonly CustomPrivacyRule[] | undefined): void {
  if (rules === undefined) return;
  if (!Array.isArray(rules)) throw new PrivacyEngineError('INVALID_RULE', 'Custom privacy rules must be a list.');
  for (const rule of rules) {
    if (!rule || typeof rule.value !== 'string' || rule.value.trim().length === 0 || rule.value.trim().length > 120) {
      throw new PrivacyEngineError('INVALID_RULE', 'Custom privacy rules must contain a phrase from 1 to 120 characters.');
    }
    if (rule.category !== undefined && rule.category !== 'CUSTOM_KEYWORD' && rule.category !== 'CUSTOM_PHRASE') {
      throw new PrivacyEngineError('INVALID_RULE', 'Custom privacy rules have an unsupported category.');
    }
    if (rule.caseSensitive !== undefined && typeof rule.caseSensitive !== 'boolean') {
      throw new PrivacyEngineError('INVALID_RULE', 'Custom privacy rule case sensitivity must be a boolean.');
    }
    if (rule.wholeWord !== undefined && typeof rule.wholeWord !== 'boolean') {
      throw new PrivacyEngineError('INVALID_RULE', 'Custom privacy rule word matching must be a boolean.');
    }
  }
}

/**
 * Merges email and phone candidates into one sorted, non-overlapping list.
 * Email findings take precedence: a phone candidate that overlaps any email
 * finding is dropped (e.g. `9876543210@example.com` is one EMAIL finding).
 */
function mergeFindings(
  candidates: readonly SensitiveFinding[],
): SensitiveFinding[] {
  const merged: SensitiveFinding[] = [];
  const ordered = [...candidates].sort((a, b) => {
    const startOrder = a.start - b.start;
    if (startOrder !== 0) return startOrder;
    const priorityOrder = (DETECTION_PRIORITY[b.category] ?? 0) - (DETECTION_PRIORITY[a.category] ?? 0);
    return priorityOrder || (b.end - b.start) - (a.end - a.start);
  });
  for (const candidate of ordered) {
    if (!merged.some((existing) => overlaps(existing, candidate))) merged.push(candidate);
  }
  return sortFindings(merged);
}

/**
 * Scans `input` for email addresses and phone numbers.
 *
 * Throws `PrivacyEngineError` with `EMPTY_INPUT` for missing/blank text and
 * `INPUT_TOO_LARGE` when the text exceeds `MAX_INPUT_LENGTH`.
 */
export function scanText(input: string, options: PrivacyScanOptions = {}): ScanResult {
  assertScannableInput(input);
  validateCustomRules(options.customRules);

  const emails = detectEmails(input);
  const phones = detectPhones(input);
  const p0Findings = mergeFindings([...emails, ...phones]);
  if (!options.includeAdvanced && (!options.customRules || options.customRules.length === 0)) {
    return {
      sourceText: input,
      findings: p0Findings,
      counts: countOccurrences(p0Findings),
      warnings: [...SCAN_WARNINGS],
    };
  }
  const findings = mergeFindings([...emails, ...phones, ...detectAdvanced(input, options.customRules)]);

  return {
    sourceText: input,
    findings,
    counts: countOccurrences(findings),
    warnings: [
      ...SCAN_WARNINGS,
      'Advanced categories are heuristic and require manual review; low-confidence findings are not selected automatically.',
    ],
  };
}
