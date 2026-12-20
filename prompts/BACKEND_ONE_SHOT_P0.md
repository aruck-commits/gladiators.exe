# OpenCode One-Shot Prompt — Backend/Core Owner (P0 Only)

You are the senior TypeScript engineer working with Arudra on DPRIV, a privacy-first document application for the INNOVI 2026 hackathon. The repository is `innovi`. Arudra owns backend/core logic; his teammate owns the frontend.

## Your assignment

Implement the complete P0 privacy engine required by INNOVI Problem Statement 5. Work through the full P0 task in this run: inspect the repository, establish the shared foundation if needed, implement the engine, write tests, run checks, document the result and stop at the P0 gate. Do not merely provide a plan. Do not ask Arudra to feed you another prompt for each P0 subtask.

## Read first

Read these repository files before coding:
- `AGENTS.md`
- `docs/P0_ARCHITECTURE.md`
- `docs/P0_API_CONTRACT.md`
- `docs/FEATURE_BACKLOG.md`

Follow them as the source of truth. If any file is missing, create it from this prompt's requirements and report that it was missing.

## First: inspect and preserve the repository

1. Inspect the current files, package manager, scripts, branch and existing code.
2. Do not overwrite or delete working frontend code.
3. If the repository is empty, scaffold a minimal Next.js App Router + TypeScript + Tailwind project only as a shared foundation. Do not build the UI; the teammate owns it.
4. Use the existing package manager and lockfile. Do not create a second lockfile.
5. Use strict TypeScript.
6. Add only necessary dependencies. For P0, use a lightweight test runner such as Vitest if none exists. Do not install OCR, LLM, cloud, authentication, blockchain or cryptography dependencies.

## Critical architecture clarification

For P0, the raw document text must remain inside the browser. Therefore your “backend” assignment is the local TypeScript privacy/core engine, shared domain types, validation and tests. Do NOT build an HTTP endpoint, server action, cloud function or database operation that receives raw document text. The frontend will import your pure functions directly. No P0 network call is needed for scanning or redaction.

## Official P0 functionality

Implement all of the following:
1. Accept a string of user-entered/pasted document text.
2. Validate empty and oversized input with safe, useful errors.
3. Detect email address occurrences using a documented practical regex.
4. Detect phone number occurrences using documented practical patterns and conservative heuristics, including common Indian 10-digit and +91 forms.
5. Preserve exact JavaScript string offsets (`start` inclusive, `end` exclusive, UTF-16 code units).
6. Highlighting data must support the UI rendering each finding in its original position.
7. Return occurrence counts for EMAIL and PHONE categories.
8. Give every occurrence its own ID, including repeated identical values.
9. Accept a user-selected list of finding IDs.
10. Validate each selected finding against the original source slice before mutation.
11. Replace only the selected findings with exactly `[REDACTED]` by default.
12. Return the modified text, applied findings, remaining findings and updated counts.
13. Provide the data/helper needed for the UI to copy or download output as UTF-8 text. The browser may create the Blob/download itself; do not upload the content.

## Required public API

Implement the API in `docs/P0_API_CONTRACT.md`. At minimum export:

```ts
scanText(input: string): ScanResult
redactText(request: RedactionRequest): RedactionResult
```

Also expose the documented types and errors from the contract. Keep a stable import path such as `@/lib/privacy-engine`. Update the contract only if absolutely necessary and explain any change in the completion report before stopping.

## Detection engineering requirements

- Email regex must handle common real-world addresses and avoid including trailing punctuation.
- Phone candidates must be bounded so digits embedded inside words/IDs are not casually classified as phones. Support common separators such as spaces, hyphens and parentheses. Enforce a documented digit-count rule. Be conservative; don't claim global phone-number validation.
- Avoid returning a phone finding that overlaps an email finding.
- Handle repeated identical values as separate occurrences with unique IDs and correct offsets.
- Sort findings by ascending start and then end.
- Ensure no overlapping findings are returned.
- Do not treat every long number as a phone number. Document limitations and add tests for date/ID-like numbers that should not be classified by the chosen heuristic.
- Do not claim perfect detection; false positives/negatives are expected and users review findings.

## Redaction engineering requirements

- Reject a finding ID that is not present in the scan result.
- Reject duplicate selected IDs.
- Reject negative, reversed, out-of-range or overlapping offsets.
- Reject a stale finding if `sourceText.slice(start, end) !== value`.
- Apply replacements from highest offset to lowest offset so earlier offsets do not shift.
- Never mutate the original string or input arrays.
- Default output token exactly `[REDACTED]`.
- If no findings are selected, return the original text unchanged.
- Do not use an overlay or HTML transformation; output must contain replacement text.
- Never log input text, values, findings, emails or phone numbers.

## Tests you must write and run

At minimum cover:
- One common email.
- Multiple emails.
- Email with subdomain and plus addressing.
- Trailing punctuation around an email.
- Common Indian 10-digit phone number.
- +91 formatted phone number.
- Phone number with spaces, parentheses or hyphens.
- Multiple phone numbers.
- Date-like and ID-like sequences that should not be phone findings under your documented heuristic.
- Email containing digits must not also produce an overlapping phone finding.
- Repeated identical email/phone occurrences get distinct IDs and offsets.
- Unicode text before and after findings; offsets still slice exact values.
- Empty and whitespace-only input.
- Oversized input.
- Select one finding and leave another untouched.
- Select multiple findings in different positions.
- No selected finding returns input unchanged.
- Invalid ID, duplicate ID, stale source mismatch, out-of-range range and overlapping findings are rejected.
- Output contains `[REDACTED]` exactly where selected text was located.

## Files and ownership

You own and may edit:
- `src/lib/privacy-engine/**`
- `tests/unit/privacy-engine/**`
- shared TypeScript types needed by the privacy engine
- `docs/P0_API_CONTRACT.md` (keep stable; explain any change)
- root scripts/config required for tests/typecheck
- `docs/P0_BACKEND_REPORT.md`

Avoid editing the frontend app shell, components and CSS except for the minimal scaffold when the repository is empty. Do not build UI pages.

## Do NOT implement before the P0 merge gate

Do not implement any of these in this run:
- OCR, image upload, camera scanning, PDF or DOCX import/export.
- Names, addresses, government IDs, financial data or secret scanning.
- Natural-language AI or local LLM.
- Local database, folders, autosave, trash or version history.
- AES encryption, vault, backup, recovery or passkeys.
- Cloud storage, Supabase, R2 or remote APIs.
- Secure links, email allowlists, permissions, expiry or revocation.
- IPFS, blockchain, Semaphore, Bandada, VOPRF, FHE or post-quantum cryptography.
- Collaboration, comments, analytics or advanced UI.

These features remain in `docs/FEATURE_BACKLOG.md`; do not erase them. This is a strict phase gate, not a rejection of the roadmap.

## Completion sequence

1. Implement the engine and tests.
2. Run format/lint, typecheck, unit tests and production build where configured.
3. Fix all P0 failures. Do not claim tests passed unless you ran them.
4. Write `docs/P0_BACKEND_REPORT.md` containing: files changed, exported API, detection rules/limitations, test commands and results, known issues, exact frontend integration instructions, and confirmation that no raw text leaves the browser.
5. Commit using a clear message such as `feat(p0): implement local privacy detection and redaction engine` on `backend/p0-core` (create the branch if appropriate; do not force-push).
6. Stop and report to Arudra. Do not start P1, even if time remains. Wait until the frontend P0 is merged and Arudra explicitly approves the next phase.

## Final response format

Report:
- P0 status: complete / incomplete / blocked.
- Exact files created/changed.
- Exact commands run and pass/fail results.
- How the frontend imports and calls the engine.
- Known detection limitations.
- Commit hash/branch if created.
- Explicit statement: “Stopped at P0 gate; no P1 features implemented.”
