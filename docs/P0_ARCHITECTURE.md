# DPRIV P0 Architecture

## 1. P0 product definition

Build the mandatory INNOVI Problem Statement 5 workflow as a polished, privacy-first text redaction application. The P0 workflow starts with pasted or typed text and ends with verified redacted text that the user can copy or download.

P0 does not include OCR, PDF upload, AI, local/cloud storage, encryption, authentication, sharing, blockchain or collaboration. Those are preserved in `FEATURE_BACKLOG.md` for later approval.

## 2. P0 user journey

1. User opens the DPRIV workspace.
2. User opens the Privacy Scan / Redaction workspace.
3. User pastes or types document text into the input area.
4. User selects **Scan text**.
5. The local privacy engine detects email addresses and phone numbers.
6. UI displays the original text with every finding highlighted.
7. UI displays counts by category and a list of individual findings.
8. User selects exactly which findings to redact.
9. User selects **Redact selected**.
10. Engine validates the original text, finding offsets and selections, then replaces selected findings with `[REDACTED]`.
11. UI displays the redacted output.
12. User copies or downloads the output as a UTF-8 `.txt` file.

## 3. Architecture principle: browser-local P0 processing

The word “backend” in the two-person work split means the backend/core owner implements the privacy engine, domain types, validation and tests. P0 does not need a remote server. This is intentional: raw document text must not leave the browser.

```text
Browser UI (friend)
  ├── Text input / original preview
  ├── Findings list / category counts
  ├── Selection controls
  └── Redacted output / copy / download
          │ imports and calls
          ▼
Local TypeScript privacy engine (Arudra)
  ├── Input validation
  ├── Email detector (regex)
  ├── Phone detector (regex + conservative heuristics)
  ├── Finding normalization / overlap handling
  ├── Count aggregation
  ├── Selection validation
  ├── Safe redaction (right-to-left offset replacement)
  └── Output/report construction
          │
          ▼
Pure functions; no network calls; no database; no PII logging
```

## 4. Suggested project layout

Preserve an existing project layout if it is already established. If the repo is new, use a simple layout similar to:

```text
innovi/
  AGENTS.md
  README.md
  docs/
    P0_ARCHITECTURE.md
    P0_API_CONTRACT.md
    DESIGN_SYSTEM.md
    FEATURE_BACKLOG.md
  prompts/
    BACKEND_ONE_SHOT_P0.md
    FRONTEND_ONE_SHOT_P0.md
  references/
    reference-ui.webp
  src/
    app/
    components/
    features/
      privacy-scan/
    lib/
      privacy-engine/
        index.ts
        types.ts
        validate.ts
        detectors/
          email.ts
          phone.ts
        scan.ts
        redact.ts
    styles/
  tests/
    unit/
    integration/
```

## 5. P0 backend/core modules

- Types: finding category, finding item, scan result, redaction request and redaction result.
- Input validation: reject empty or over-limit input with user-readable errors.
- Email detection: identify email occurrences and preserve exact source offsets.
- Phone detection: identify common phone-number patterns, including common Indian 10-digit and +91 forms, with conservative boundary/length checks. Do not claim support for every world's numbering plan.
- Overlap handling: findings must not overlap; email candidates take precedence over phone candidates when a digit sequence is part of an email token.
- Finding IDs: unique per occurrence, deterministic for the same input/offsets, and not derived by exposing PII in logs.
- Counts: count occurrences per category, not unique distinct values.
- Redaction: validate that each selected finding refers to the exact original source slice; reject stale or invalid ranges; apply replacements from right to left so offsets do not shift.
- Replacement: default exactly `[REDACTED]` for P0. Custom per-category labels are a later feature unless trivially supported without destabilizing P0.
- Result: return modified text, selected findings, counts and a machine-readable report.

## 6. P0 frontend pages/states

Build only the P0 UI now:

- DPRIV app shell matching the design system.
- A compact workspace overview / start screen with one clear **New privacy scan** action.
- Privacy Scan / Redaction workspace with input textarea, character count, scan action and clear/reset action.
- Scan-results state with highlighted original text, category counts and individual selectable findings.
- Redacted-output state with original/redacted comparison, copy button, download `.txt` button and a clear success/error state.
- Empty, loading, no-findings, invalid-input and scan-error states.

Do not create fake functional screens for OCR, cloud vault, AI, sharing or advanced settings before P0 merges. Their design requirements remain recorded in `FEATURE_BACKLOG.md`.

## 7. Integration boundary

The UI calls only the exported functions in `P0_API_CONTRACT.md`. Do not use HTTP for P0 scanning/redaction. No raw text goes into server actions, Route Handlers, database tables, analytics, telemetry or third-party services.

## 8. P0 definition of done

- All official mandatory requirements are implemented.
- Unit tests cover email, phone, multiple occurrences, repeated identical values, punctuation, Unicode, boundary cases, overlapping candidates, empty/oversized text and invalid/stale selections.
- Frontend calls the real engine; no duplicate detector exists in the UI.
- Original and redacted text are rendered as text, not injected HTML.
- Copy and download work in a real browser.
- Responsive layout works at desktop and mobile widths.
- No purple/violet/indigo/magenta styling, no fake controls, and no overdone animations.
- Lint, typecheck, unit tests, integration tests and production build pass.
- Both P0 branches are merged to `main` and the end-to-end workflow is manually verified.
- Developers write their completion reports and stop for approval.
