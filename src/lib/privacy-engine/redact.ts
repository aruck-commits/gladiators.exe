/**
 * Redaction and presentation helpers (P0).
 *
 * `redactText` validates every selected finding against the original source
 * before mutating anything, then applies replacements from the highest
 * offset to the lowest so earlier offsets never shift.
 *
 * `getHighlightedSegments` splits the source text into alternating plain
 * and finding-owned segments so the UI can render highlights without HTML
 * injection.
 */

import type {
  FindingCategory,
  RedactionRequest,
  RedactionResult,
  SensitiveFinding,
} from './types';
import { PrivacyEngineError } from './types';
import {
  assertRedactableSource,
  assertSourceMatches,
  assertValidFindings,
  countOccurrences,
  DEFAULT_REPLACEMENT,
  resolveSelection,
  sortFindings,
} from './validate';

function assertRequestShape(request: unknown): asserts request is RedactionRequest {
  if (typeof request !== 'object' || request === null) {
    throw new PrivacyEngineError(
      'INVALID_SELECTION',
      'A valid redaction request is required.',
    );
  }
}

/**
 * Replaces the selected findings in `sourceText` with the replacement
 * token (default: exactly `[REDACTED]`).
 *
 * Throws `PrivacyEngineError` with:
 * - `EMPTY_INPUT` / `INPUT_TOO_LARGE` for invalid source text,
 * - `INVALID_FINDING` for malformed or out-of-range findings,
 * - `OVERLAPPING_FINDINGS` when the findings list overlaps itself,
 * - `INVALID_SELECTION` for unknown or duplicate selected ids,
 * - `SOURCE_MISMATCH` when a selected finding no longer matches the source.
 *
 * Inputs are never mutated. With an empty selection the source text is
 * returned unchanged.
 */
export function redactText(request: RedactionRequest): RedactionResult {
  assertRequestShape(request);

  const { sourceText, findings, selectedFindingIds } = request;
  assertRedactableSource(sourceText);
  assertValidFindings(findings, sourceText);

  const replacement: string = request.replacement ?? DEFAULT_REPLACEMENT;
  if (typeof replacement !== 'string') {
    throw new PrivacyEngineError('INVALID_SELECTION', 'Replacement text must be a string.');
  }

  const selected = resolveSelection(findings, selectedFindingIds);
  assertSourceMatches(selected, sourceText);

  const selectedIds = new Set(selected.map((finding) => finding.id));
  const remainingFindings = sortFindings(
    findings.filter((finding) => !selectedIds.has(finding.id)),
  );
  const redactedFindings = sortFindings(selected);

  // Apply replacements from the highest offset to the lowest so earlier
  // offsets stay valid while the string is rebuilt.
  const descending = [...selected].sort((a, b) => b.start - a.start || b.end - a.end);
  let redactedText = sourceText;
  for (const finding of descending) {
    const categoryReplacement = request.replacementLabels?.[finding.category] ?? replacement;
    if (typeof categoryReplacement !== 'string' || categoryReplacement.length === 0 || categoryReplacement.length > 100) {
      throw new PrivacyEngineError('INVALID_SELECTION', 'Replacement labels must be short, non-empty strings.');
    }
    redactedText =
      redactedText.slice(0, finding.start) + categoryReplacement + redactedText.slice(finding.end);
  }
  const failedFindingIds = selected
    .filter((finding) => redactedText.includes(finding.value))
    .map((finding) => finding.id);

  return {
    redactedText,
    redactedFindings,
    remainingFindings,
    counts: countOccurrences(remainingFindings),
    replacement,
    replacementLabels: request.replacementLabels,
    verification: {
      verified: failedFindingIds.length === 0,
      checkedFindingIds: selected.map((finding) => finding.id),
      failedFindingIds,
    },
  };
}

export interface HighlightSegment {
  text: string;
  findingId?: string;
  category?: FindingCategory;
}

/**
 * Splits `sourceText` into ordered, gap-free segments: plain text has no
 * `findingId`, while finding-owned segments carry their id and category so
 * the UI can highlight them in place. The concatenation of all segment
 * `text` values always equals `sourceText` exactly.
 *
 * `findings` must come from the same source text: they are validated for
 * bounds, uniqueness, non-overlap and exact source slices.
 */
export function getHighlightedSegments(
  sourceText: string,
  findings: SensitiveFinding[],
): HighlightSegment[] {
  if (typeof sourceText !== 'string') {
    throw new PrivacyEngineError('EMPTY_INPUT', 'Source text is required to build highlights.');
  }
  assertValidFindings(findings, sourceText);
  assertSourceMatches(findings, sourceText);

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const finding of sortFindings(findings)) {
    if (finding.start > cursor) {
      segments.push({ text: sourceText.slice(cursor, finding.start) });
    }
    segments.push({
      text: sourceText.slice(finding.start, finding.end),
      findingId: finding.id,
      category: finding.category,
    });
    cursor = finding.end;
  }
  if (cursor < sourceText.length) {
    segments.push({ text: sourceText.slice(cursor) });
  }
  return segments;
}
