/**
 * Input, finding and selection validation for the DPRIV P0 privacy engine.
 *
 * Every function here is pure and throws `PrivacyEngineError` with a typed
 * `PrivacyEngineErrorCode`. Error messages never contain source text or
 * detected values.
 */

import {
  CategoryCounts,
  FindingCategory,
  PrivacyEngineError,
  SensitiveFinding,
} from './types';

/** Maximum number of UTF-16 code units accepted by `scanText` / `redactText`. */
export const MAX_INPUT_LENGTH = 100_000;

/** Default replacement token. Exactly this string, no variations. */
export const DEFAULT_REPLACEMENT = '[REDACTED]';

/** Fixed, P0-safe warnings returned with every scan result. */
export const SCAN_WARNINGS: readonly string[] = [
  'Detection is heuristic and not exhaustive; review every finding before relying on the output.',
  'Phone detection is limited to common Indian 10-digit mobile-style and +91 forms; other formats may be missed.',
];

function assertStringInput(input: unknown, label: string): asserts input is string {
  if (typeof input !== 'string' || input.length === 0 || input.trim().length === 0) {
    throw new PrivacyEngineError(
      'EMPTY_INPUT',
      `${label} is required. Enter or paste some text before continuing.`,
    );
  }
  if (input.length > MAX_INPUT_LENGTH) {
    throw new PrivacyEngineError(
      'INPUT_TOO_LARGE',
      `${label} exceeds the ${MAX_INPUT_LENGTH}-character limit. Shorten the text and try again.`,
    );
  }
}

/** Rejects missing, empty, whitespace-only or oversized document text. */
export function assertScannableInput(input: unknown): asserts input is string {
  assertStringInput(input, 'Document text');
}

/** Validates the `sourceText` field of a redaction request. */
export function assertRedactableSource(sourceText: unknown): asserts sourceText is string {
  assertStringInput(sourceText, 'Source text');
}

const FINDING_CATEGORIES: readonly FindingCategory[] = [
  'EMAIL', 'PHONE', 'NAME', 'ADDRESS', 'PAN', 'AADHAAR', 'PASSPORT',
  'BANK_ACCOUNT', 'IFSC', 'UPI', 'PASSWORD', 'API_KEY', 'JWT', 'CREDENTIAL',
  'CUSTOM_KEYWORD', 'CUSTOM_PHRASE',
];

const DETECTION_METHODS = new Set(['REGEX', 'CONTEXT', 'CUSTOM', 'LOCAL_NLP']);

function isCategory(value: unknown): value is FindingCategory {
  return typeof value === 'string' && FINDING_CATEGORIES.includes(value as FindingCategory);
}

/**
 * Structural validation of a findings list: types, integer offsets,
 * bounds inside `sourceText`, unique ids and mutual non-overlap.
 * Never mutates the supplied array.
 */
export function assertValidFindings(
  findings: unknown,
  sourceText: string,
): asserts findings is SensitiveFinding[] {
  if (!Array.isArray(findings)) {
    throw new PrivacyEngineError('INVALID_FINDING', 'Findings must be a list.');
  }

  const seenIds = new Set<string>();
  for (const finding of findings) {
    if (typeof finding !== 'object' || finding === null) {
      throw new PrivacyEngineError('INVALID_FINDING', 'A finding is malformed.');
    }
    const { id, category, value, start, end, detector } = finding as Partial<SensitiveFinding>;
    if (typeof id !== 'string' || id.length === 0) {
      throw new PrivacyEngineError('INVALID_FINDING', 'A finding has an invalid identifier.');
    }
    if (seenIds.has(id)) {
      throw new PrivacyEngineError('INVALID_FINDING', 'Finding identifiers must be unique.');
    }
    seenIds.add(id);
    if (!isCategory(category)) {
      throw new PrivacyEngineError('INVALID_FINDING', 'A finding has an unknown category.');
    }
    if (typeof detector !== 'string' || !DETECTION_METHODS.has(detector)) {
      throw new PrivacyEngineError('INVALID_FINDING', 'A finding has an unknown detector.');
    }
    if (typeof value !== 'string' || value.length === 0) {
      throw new PrivacyEngineError('INVALID_FINDING', 'A finding has an invalid value.');
    }
    if (
      typeof start !== 'number' ||
      typeof end !== 'number' ||
      !Number.isInteger(start) ||
      !Number.isInteger(end)
    ) {
      throw new PrivacyEngineError('INVALID_FINDING', 'Finding offsets must be integers.');
    }
    if (start < 0 || end <= start || end > sourceText.length) {
      throw new PrivacyEngineError(
        'INVALID_FINDING',
        'Finding offsets are out of range for the source text.',
      );
    }
    const confidence = (finding as Partial<SensitiveFinding>).confidence;
    if (confidence !== undefined && (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1)) {
      throw new PrivacyEngineError('INVALID_FINDING', 'A finding has an invalid confidence score.');
    }
  }

  const sorted = sortFindings(findings);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].start < sorted[i - 1].end) {
      throw new PrivacyEngineError(
        'OVERLAPPING_FINDINGS',
        'Findings must not overlap each other.',
      );
    }
  }
}

/** Returns a new array sorted by ascending `start`, then ascending `end`. */
export function sortFindings(findings: readonly SensitiveFinding[]): SensitiveFinding[] {
  return [...findings].sort((a, b) => a.start - b.start || a.end - b.end);
}

/**
 * Resolves `selectedFindingIds` against the supplied findings list.
 * Rejects unknown ids and duplicate ids with `INVALID_SELECTION`.
 * Returns a new array; never mutates the inputs.
 */
export function resolveSelection(
  findings: readonly SensitiveFinding[],
  selectedFindingIds: unknown,
): SensitiveFinding[] {
  if (!Array.isArray(selectedFindingIds)) {
    throw new PrivacyEngineError('INVALID_SELECTION', 'Selection must be a list of finding ids.');
  }
  const ids: unknown[] = selectedFindingIds;

  const byId = new Map<string, SensitiveFinding>();
  for (const finding of findings) {
    byId.set(finding.id, finding);
  }

  const selected: SensitiveFinding[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id !== 'string') {
      throw new PrivacyEngineError(
        'INVALID_SELECTION',
        'A selected finding does not exist in the findings list.',
      );
    }
    const finding = byId.get(id);
    if (!finding) {
      throw new PrivacyEngineError(
        'INVALID_SELECTION',
        'A selected finding does not exist in the findings list.',
      );
    }
    if (seen.has(id)) {
      throw new PrivacyEngineError('INVALID_SELECTION', 'Duplicate findings in the selection.');
    }
    seen.add(id);
    selected.push(finding);
  }
  return selected;
}

/**
 * Requires `sourceText.slice(start, end) === value` for every supplied
 * finding; otherwise the finding is stale or forged.
 */
export function assertSourceMatches(
  findings: readonly SensitiveFinding[],
  sourceText: string,
): void {
  for (const finding of findings) {
    if (sourceText.slice(finding.start, finding.end) !== finding.value) {
      throw new PrivacyEngineError(
        'SOURCE_MISMATCH',
        'A selected finding no longer matches the source text. Re-scan the text and try again.',
      );
    }
  }
}

/** Counts occurrences (not distinct values) per category. */
export function countOccurrences(findings: readonly SensitiveFinding[]): CategoryCounts {
  const counts: CategoryCounts = { EMAIL: 0, PHONE: 0 };
  for (const finding of findings) {
    if (counts[finding.category] === undefined) counts[finding.category] = 0;
    counts[finding.category] += 1;
  }
  return counts;
}
