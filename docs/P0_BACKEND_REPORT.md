# DPRIV P0 — Backend/Core Completion Report

**Status:** P0 complete
**Branch:** `backend/p0-core`
**Owner:** Arudra (backend/core)
**Scope:** Local TypeScript privacy engine only — detection, validation, redaction, highlighting, tests.

---

## 1. Files created/changed

All files are new. No existing file was modified. `package.json`, configs, `AGENTS.md`,
other docs, `src/app/**`, `src/components/**`, `src/features/**` and `src/styles/**` were
not touched, and **no dependency was added**.

| File | Purpose |
| --- | --- |
| `src/lib/privacy-engine/types.ts` | Contract types, `PrivacyEngineError`, `isPrivacyEngineError` |
| `src/lib/privacy-engine/validate.ts` | Input limits, finding/selection validation, counting, sorting |
| `src/lib/privacy-engine/detectors/email.ts` | Email detector (regex + plausibility filter) |
| `src/lib/privacy-engine/detectors/phone.ts` | Phone detector (regex + conservative India heuristics) |
| `src/lib/privacy-engine/scan.ts` | `scanText` — validation, detection, precedence, counts |
| `src/lib/privacy-engine/redact.ts` | `redactText` and `getHighlightedSegments` |
| `src/lib/privacy-engine/index.ts` | Public export surface (stable path `@/lib/privacy-engine`) |
| `tests/unit/privacy-engine/helpers.ts` | Test helper for asserting typed error codes |
| `tests/unit/privacy-engine/scan.test.ts` | 24 detection/input tests |
| `tests/unit/privacy-engine/redact.test.ts` | 16 redaction tests |
| `tests/unit/privacy-engine/highlight.test.ts` | 9 highlight-segment tests |
| `tests/unit/privacy-engine/errors.test.ts` | 3 typed-error tests |
| `docs/P0_BACKEND_REPORT.md` | This report |

`docs/P0_API_CONTRACT.md` was **not** modified — the implementation matches it exactly.

## 2. Exported API (stable import path `@/lib/privacy-engine`)

```ts
// Functions (exact contract signatures)
function scanText(input: string): ScanResult
function redactText(request: RedactionRequest): RedactionResult
function getHighlightedSegments(
  sourceText: string,
  findings: SensitiveFinding[]
): Array<{ text: string; findingId?: string; category?: FindingCategory }>

// Types (exact contract)
type FindingCategory = 'EMAIL' | 'PHONE'
interface SensitiveFinding { id; category; value; start; end; detector: 'REGEX' }
interface CategoryCounts { EMAIL: number; PHONE: number }
interface ScanResult { sourceText; findings; counts; warnings }
interface RedactionRequest { sourceText; findings; selectedFindingIds; replacement? }
interface RedactionResult { redactedText; redactedFindings; remainingFindings; counts; replacement }
type PrivacyEngineErrorCode =
  'EMPTY_INPUT' | 'INPUT_TOO_LARGE' | 'INVALID_FINDING' |
  'INVALID_SELECTION' | 'OVERLAPPING_FINDINGS' | 'SOURCE_MISMATCH'

// Error handling: typed error class (contract allows class OR result union)
class PrivacyEngineError extends Error { readonly code: PrivacyEngineErrorCode }
function isPrivacyEngineError(error: unknown): error is PrivacyEngineError

// Small additive exports (do not change any contract signature)
const MAX_INPUT_LENGTH = 100_000        // UTF-16 code units
const DEFAULT_REPLACEMENT = '[REDACTED]'
interface HighlightSegment { text: string; findingId?: string; category?: FindingCategory }
```

`HighlightSegment` is a named alias of the contract's inline return type (structural
identity, no behavioural difference). Everything above is additive; nothing in the
contract was removed or renamed.

**Behaviour summary**

- `scanText` throws `EMPTY_INPUT` for missing/empty/whitespace-only text and
  `INPUT_TOO_LARGE` above 100 000 characters. Otherwise returns findings sorted by
  ascending `start` then `end`, non-overlapping, with occurrence counts and fixed,
  P0-safe `warnings`.
- IDs are deterministic and PII-free: `EMAIL_<startOffset>` / `PHONE_<startOffset>`
  (unique because findings never overlap).
- `redactText` validates in order: source text limits → structural finding validation
  (integer, in-range, unique ids, mutual non-overlap) → selection resolution (unknown
  or duplicate ids rejected) → `sourceText.slice(start, end) === value` for every
  selected finding → right-to-left replacement. Empty selection returns the source
  unchanged. Inputs are never mutated.
- `getHighlightedSegments` validates bounds/overlap/source slices, then returns
  gap-free segments whose concatenation equals `sourceText` exactly (safe for
  text-node rendering; no HTML is produced anywhere).

## 3. Detection rules

### Email (`detectors/email.ts`)

Practical regex (documented, not RFC-complete):

```
local  : [A-Za-z0-9._%+-]+
domain : [A-Za-z0-9-]+ ( '.' [A-Za-z0-9-]+ )* '.' [A-Za-z]{2,}
```

- Trailing sentence punctuation (`. , ; ) !`) is never part of the value because the
  match must end with `.<2+ letters>`.
- A plausibility filter rejects `..` runs, leading/trailing `.` in the local part and
  hyphen-edged/dot-run domain labels; rejected candidates restart one character later
  so a shorter valid match inside them is still found.
- Subdomains (`mail.example.co.uk`) and plus addressing (`user+tag@…`) are supported.

### Phone (`detectors/phone.ts`)

```
optional prefix : +91 | 91 | 0091 | 0
separators      : single space, hyphen or dot between digits
national number : exactly 10 digits (one run or grouped, e.g. 98765 43210)
```

Post-match heuristics (all required):

1. exactly 10 national digits after any prefix;
2. first national digit is **6–9** (Indian mobile range) — this is what excludes
   dates (`12/05/1990`, `1990-05-12`), years, invoice/order IDs
   (`12345-67890`, `AB1234567890`) and other long digit runs;
3. safe boundaries: not glued to letters/digits/`_`, not a fragment of a
   `123.456` decimal/ID sequence, and only adjacent to plausible surrounding
   characters (whitespace, `(` `)`, `,` `;` `!`, `@`, sentence-ending `.`).

### Precedence and aggregation

- Email findings take precedence: any phone candidate overlapping an email finding is
  dropped (e.g. `9876543210@example.com` is one EMAIL finding, never a phone).
- Both detectors emit non-overlapping matches; the merged list is re-sorted by
  `start` then `end`.
- Counts are occurrences, not distinct values.
- Repeated identical values get distinct IDs/offsets (IDs derive from offsets only).

### Honest limitations (P0, by design)

- **Phone:** landline/STD forms (`011 23456789`), non-Indian numbers, short codes,
  vanity numbers, `(`/`)` grouping *inside* a number (`(98765) 43210`) and other
  separators (`/`) are **not** detected. Numbers must start with 6–9 after any
  prefix, so valid mobile numbers written with unusual prefixes may be missed.
  False positives remain possible (e.g. a bare 10-digit run that merely looks like
  a mobile number); **users must review every finding**.
- **Email:** not RFC 5322-complete — no quoted local parts (`"a b"@x.com`),
  no IP-literal domains, TLD must be 2+ letters, IDN/Unicode local parts not matched.
- Detection is **not exhaustive** and makes no claim of complete anonymisation,
  legal compliance or guaranteed privacy. Both `scanResult.warnings` and this report
  say so.

## 4. Test commands and results (real output)

Run in `C:\Users\DELL\gladiators-wt\backend-p0-core` after `npm install`:

| Command | Result |
| --- | --- |
| `npm test` | **PASS** — `Test Files 5 passed (5)`, `Tests 54 passed (54)` (52 new privacy-engine tests + 2 pre-existing smoke tests; 0 failed) |
| `npm run typecheck` | **PASS** — `tsc --noEmit`, no output, exit 0 |
| `npm run lint` | **PASS** — `eslint`, no output, exit 0 |
| `npm run build` | **PASS** — `✓ Compiled successfully`, `✓ Generating static pages (4/4)` |

Captured `npm test` summary:

```
 Test Files  5 passed (5)
      Tests  54 passed (54)
   Duration  7.46s
```

Coverage of the required cases: single/multiple emails, subdomain + plus-addressing,
trailing punctuation, Indian 10-digit phone, `+91` forms (space/hyphen/no separator),
parenthesised numbers, multiple phones, date-like and ID-like sequences that must
NOT be flagged, digit-heavy emails producing no overlapping phone finding, repeated
identical values with distinct IDs/offsets, Unicode/astral text with exact slicing,
empty and whitespace-only input, oversized input (and the exact-limit input),
select-one-leave-one, multiple selections, no-selection-unchanged, invalid/duplicate/
stale/out-of-range/overlapping rejections, `[REDACTED]` placed exactly where selected,
input non-mutation, determinism, and safe warnings/error messages.

## 5. Known issues

1. **Pre-existing typecheck ordering quirk (not mine):** on a fresh clone,
   `npm run typecheck` fails with `src/app/layout.tsx(20,50): error TS2304: Cannot find
   name 'LayoutProps'` because Next.js generates `.next/types` during `next build`.
   Verified this failure exists on the base commit without my changes (stash test).
   Running `npm run build` once (or before typecheck) resolves it; all four commands
   pass in the order test → build → typecheck. I did not edit `src/app/layout.tsx`.
2. No engine defects known at this time; all 52 engine tests pass.
3. Detection limitations in §3 are inherent to the documented heuristics, not bugs.

## 6. Frontend integration instructions

Import everything from the stable path — **never duplicate regex/redaction logic in
components**:

```ts
import {
  scanText,
  redactText,
  getHighlightedSegments,
  isPrivacyEngineError,
} from '@/lib/privacy-engine';
import type { ScanResult, RedactionResult, SensitiveFinding } from '@/lib/privacy-engine';

// 1) Scan
let scan: ScanResult;
try {
  scan = scanText(inputText);
} catch (error) {
  if (isPrivacyEngineError(error)) {
    // error.code: 'EMPTY_INPUT' | 'INPUT_TOO_LARGE'
    // error.message is fixed and safe — it never contains document text
    setStatus(error.message);
  }
  return;
}

// 2) Highlight for rendering — build segments, then render each `text` as a
//    React text node (never dangerouslySetInnerHTML)
const segments = getHighlightedSegments(scan.sourceText, scan.findings);

// 3) Redact the user-selected finding ids
try {
  const result: RedactionResult = redactText({
    sourceText: scan.sourceText,
    findings: scan.findings,
    selectedFindingIds: selectedIds,       // string[] from the checkboxes
    // replacement: optional, defaults to exactly '[REDACTED]'
  });
  setOutput(result.redactedText);           // result.remainingFindings / counts too
} catch (error) {
  if (isPrivacyEngineError(error)) {
    // 'INVALID_SELECTION' | 'INVALID_FINDING' | 'OVERLAPPING_FINDINGS' |
    // 'SOURCE_MISMATCH' — show error.message; ask the user to re-scan
    setStatus(error.message);
  }
}

// 4) Copy / download stays in the browser (UTF-8 .txt):
//    navigator.clipboard.writeText(result.redactedText)
//    new Blob([result.redactedText], { type: 'text/plain;charset=utf-8' })
```

Notes for the UI owner:

- Highlight the **original** text with the findings from the same `scanText` call;
  `getHighlightedSegments` validates slices and will throw `SOURCE_MISMATCH` if the
  source text has changed since the scan (ask the user to re-scan).
- `scan.warnings` must be surfaced to the user ("review findings; detection is not
  exhaustive").
- Wrap engine calls in `try/catch` and branch with `isPrivacyEngineError`; never
  render `error.stack`.

## 7. Privacy confirmation

- The engine is pure, deterministic TypeScript: **no network calls, no fetch/XHR, no
  storage, no server endpoint, no telemetry, no `console.*` logging anywhere** in
  `src/lib/privacy-engine/**` (enforced by code review; lint/typecheck/tests pass).
- Raw document text, finding values, emails and phone numbers never leave the browser:
  the frontend imports these functions directly, so scanning and redaction happen
  in-process. Copy/download is performed by the browser (`Clipboard` / `Blob`), not
  uploaded.
- Error messages and finding IDs are fixed/offset-based and never embed user text.
- No crypto, no P1 features, no dependencies added.

---

Stopped at P0 gate; no P1 features implemented.
