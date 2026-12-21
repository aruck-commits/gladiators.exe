# DPRIV Feature Backlog — Preserved Ideas

This file preserves the product ideas selected or discussed. It is a roadmap, not authorization to implement them during P0. P0 must be merged and manually verified before any P1 or later work begins.

## P0 — INNOVI mandatory redaction workflow

- Text area to paste or enter document text.
- Display entered content.
- Detect email addresses and phone numbers using patterns/regular expressions.
- Highlight findings.
- Display counts by category.
- Let users select individual findings.
- Replace selected findings with `[REDACTED]`.
- Display modified text.
- Copy or download redacted output.

## P1 — User-selected product features for later approval

### Documents and workspace
- Create a blank document.
- Edit documents with bold, headings, lists and tables.
- Automatic saving.
- Create folders such as College, Personal and Finance.
- Search and filter by name, file type and date.
- View and restore previous versions.
- Import PDF, Word, text and image files.
- Export PDF, Word and text formats.
- Trash folder with restore.

### Physical document digitization
- Extract text from photos/scans.
- Reconstruct headings, paragraphs and tables as closely as possible.
- Let users correct extracted text.
- Scan multiple pages into one document.
- Hindi and other Indian-language OCR support.

### Advanced privacy detection and redaction
- **P1-C implemented:** modular browser-local detection for names, contextual addresses, Indian identifiers, financial identifiers, common secrets and custom rules; confidence review, category filters, bulk selection, custom replacement labels and output verification are available in Privacy Scan.
- Detect personal names.
- Detect home and office addresses.
- Detect PAN, Aadhaar, passport and other ID patterns.
- Detect bank and financial information.
- Detect passwords, API keys, access tokens and other secrets.
- Inspect hidden document metadata, comments, tracked changes and embedded content.
- Detect sensitive information inside images/scans.
- User-defined custom redaction rules.
- Bulk/category-wise redaction.
- Custom replacement labels such as `[EMAIL]`, `[PHONE]`, `[PRIVATE]`.
- Permanent PDF content removal, not overlay-only redaction.
- Re-scan and verify the output.

### AI
- Natural-language instructions such as “hide all personal details but keep company names”.
- Local AI processing on the user's device.
- P1-C does not enable WebLLM yet. The current instruction control is a deterministic rules-based fallback and rejects unsupported instructions.

### Storage and protection
- Local device storage.
- **P1-D implemented:** browser-local AES-256-GCM vault with password-wrapped data key, recovery-key recovery, automatic locking, safe plaintext migration, encrypted `.dpriv` export and authenticated restore.
- Optional encrypted online backup remains future work; DPRIV never uploads vault contents.
- Passkey/biometric authentication on supported devices.

### Sharing and collaboration
- **P1-E implemented:** Browser-encrypted share snapshots with independent per-share keys, secret-link fragments, password-protected key wrappers, verified-email restrictions, server-side permissions, expiry, revocation, recipient watermarks, activity history, encrypted comments and optimistic encrypted revisions. Requires configured Supabase; cross-device cloud verification remains outstanding.
- Real-time collaborative editing remains future work.

### Product polish
- Activity timeline covering create/edit/share/delete events.
- Responsive mobile/tablet layout.
- Light and dark themes.
- Subtle animations.
- Keyboard navigation and accessibility.

## Research/future ideas discussed but not selected as P0

- Post-quantum cryptography, including ML-KEM and hybrid approaches such as X-Wing.
- IPFS for optional encrypted file distribution.
- Semaphore zero-knowledge access proofs.
- Bandada group management.
- VOPRF-based privacy-preserving identity checks.
- Decentralized identity / ENS / DID integrations.
- Fully homomorphic encryption (OpenFHE).
- Differential privacy / OpenDP analytics.
- On-chain document fingerprints or timestamps.
- Document assistant, summarization and Q&A.
- Privacy risk scoring and automatic classification.
- Screenshot deterrence using watermarks and restricted viewing.

## P0 gate

No P1 or future implementation may begin until both backend P0 and frontend P0 are merged into `main`, the end-to-end P0 flow is manually verified, and Arudra explicitly approves the next phase.
