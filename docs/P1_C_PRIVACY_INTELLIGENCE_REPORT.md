# DPRIV P1-C — Advanced Privacy Intelligence report

## Implemented

Privacy Scan now keeps the original `scanText(text)` P0 behavior and adds opt-in advanced detection through `scanText(text, { includeAdvanced: true, customRules })`. Processing remains pure, deterministic and browser-local.

Supported detectors:

- Email and Indian mobile phone patterns from P0.
- Capitalized personal-name candidates and context-labeled names using local heuristics.
- Contextual home, work, residential and business address candidates.
- Indian PAN patterns.
- Aadhaar candidates only when nearby Aadhaar/Aadhar/UIDAI context is present.
- Passport candidates only when nearby passport/travel-document context is present.
- Bank-account candidates with account/bank context and IFSC codes.
- UPI IDs.
- Password assignments, common API-key prefixes, JWT-like tokens and bearer/basic credentials.
- User-defined case-insensitive exact phrases or whole-word custom rules.

Every advanced finding carries exact UTF-16 offsets, a stable category/offset ID, confidence, detection method and `unreviewed` status. Overlaps are resolved deterministically, with email and phone precedence. Values are never logged.

## Redaction and UI

The Privacy Scan UI now provides category filters, confidence/method indicators, manual dismissal, select-visible/clear-visible bulk actions, custom replacement labels, a local instruction-policy parser and a redaction summary. Low-confidence findings are not selected automatically. Redaction supports category-specific labels and returns a verification summary; the UI warns when a selected value is still present in the output.

The instruction field accepts supported requests such as “remove names, emails and phone numbers, but keep company names” and requires user review of the proposed policy. WebLLM was investigated but not installed because browser model/runtime compatibility was not verified in this project. No fake AI inference is presented; the deterministic fallback is labeled as such.

## Limitations

This is not exhaustive PII detection and is not an anonymization guarantee. Name and address detection are heuristic and may miss or misclassify text. Aadhaar, passport and bank-account candidates intentionally require contextual signals to reduce false positives. Passport formats outside the supported candidate pattern, non-Indian phone formats, tables, document metadata, comments, tracked changes, images that have not gone through P1-B OCR, and arbitrary secrets are not comprehensively covered. Users must review findings and output.

OCR-corrected text from P1-B can be scanned through the existing in-memory handoff; offsets are calculated against the corrected text received by P0/P1-C. No content is put in URLs, storage for policy execution, logs or remote services.

## Verification

The added tests cover PAN, contextual Aadhaar handling, names, addresses, bank/IFSC/UPI, password/API/JWT patterns, custom rules, instruction parsing, confidence metadata, overlap-compatible output, custom replacement labels and verification. Existing P0, P1-A and P1-B tests remain in the same suite.

Commands:

```text
npx.cmd vitest run --testTimeout=15000
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```
