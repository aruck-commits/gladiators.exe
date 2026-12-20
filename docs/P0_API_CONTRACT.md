# DPRIV P0 API Contract

This is the single contract shared by the backend/core owner and frontend owner. The backend implementation must export this contract. The UI must import and use it; it must not duplicate detection or redaction code.

## Types

```ts
export type FindingCategory = 'EMAIL' | 'PHONE';

export interface SensitiveFinding {
  id: string;
  category: FindingCategory;
  value: string;
  start: number;
  end: number;
  detector: 'REGEX';
}

export interface CategoryCounts {
  EMAIL: number;
  PHONE: number;
}

export interface ScanResult {
  sourceText: string;
  findings: SensitiveFinding[];
  counts: CategoryCounts;
  warnings: string[];
}

export interface RedactionRequest {
  sourceText: string;
  findings: SensitiveFinding[];
  selectedFindingIds: string[];
  replacement?: string; // defaults to '[REDACTED]'
}

export interface RedactionResult {
  redactedText: string;
  redactedFindings: SensitiveFinding[];
  remainingFindings: SensitiveFinding[];
  counts: CategoryCounts;
  replacement: string;
}

export type PrivacyEngineErrorCode =
  | 'EMPTY_INPUT'
  | 'INPUT_TOO_LARGE'
  | 'INVALID_FINDING'
  | 'INVALID_SELECTION'
  | 'OVERLAPPING_FINDINGS'
  | 'SOURCE_MISMATCH';
```

## Required exported functions

```ts
export function scanText(input: string): ScanResult;

export function redactText(request: RedactionRequest): RedactionResult;

export function getHighlightedSegments(
  sourceText: string,
  findings: SensitiveFinding[]
): Array<{
  text: string;
  findingId?: string;
  category?: FindingCategory;
}>;
```

`getHighlightedSegments` may instead live in a UI utility if the backend owner documents that choice and both developers agree. Detection and redaction logic must stay in the privacy engine.

## Behaviour requirements

- `scanText` is deterministic and has no network or storage side effects.
- Finding `start` and `end` use JavaScript UTF-16 string offsets because the UI will use JavaScript string slicing. `end` is exclusive.
- Each occurrence receives its own finding, even when identical values repeat.
- Findings are sorted by ascending `start`, then ascending `end`.
- `counts` count occurrences, not distinct values.
- Email candidates take precedence over overlapping phone candidates.
- Phone detection uses conservative patterns and documented heuristics; false positives are possible and findings must be user-reviewable.
- `redactText` accepts only finding IDs that exist in the supplied finding list and source text.
- For every selected finding, require `sourceText.slice(start, end) === value`; otherwise throw/return `SOURCE_MISMATCH`.
- Reject overlapping ranges and duplicate IDs.
- Apply replacements in descending offset order so earlier offsets remain valid.
- Default replacement is exactly `[REDACTED]`.
- Return both redacted and remaining findings; do not mutate the request or source data.
- No source text or finding values may be logged.

## Error handling

Use a typed error class or a documented result union. The UI must display safe, understandable messages without exposing stack traces. Do not silently swallow invalid selections or stale findings.

## Frontend usage example

```ts
const scan = scanText(inputText);
setScanResult(scan);

const result = redactText({
  sourceText: inputText,
  findings: scan.findings,
  selectedFindingIds: selectedIds,
});
setRedactionResult(result);
```

## Important

This is a local TypeScript API, not an HTTP API for P0. The frontend imports it directly. Do not send raw text to a server to perform the scan or redaction.
