# DPRIV — Shared OpenCode Instructions

You are helping build DPRIV, a privacy-first document workspace for the INNOVI 2026 hackathon. The repository is named `innovi`. The two developers are: backend/core owner Arudra, and frontend/UI owner (his teammate).

## Absolute build gate

The current milestone is **P0 only**: the complete mandatory text-based redaction workflow from INNOVI Problem Statement 5. Implement the P0 scope described in `docs/P0_ARCHITECTURE.md` and `docs/P0_API_CONTRACT.md`.

When the work assigned in the current prompt is complete:
1. Run relevant tests and report actual command output / pass-fail counts.
2. Write a concise completion report in `docs/P0_BACKEND_REPORT.md` or `docs/P0_FRONTEND_REPORT.md`, as applicable.
3. List known limitations honestly.
4. Stop. Do not start P1, stretch goals or future features.
5. Do not proceed until Arudra explicitly approves after both backend and frontend P0 work is merged and verified on `main`.

A single prompt should drive the assigned P0 work to completion. Do not ask the user to manually provide a new prompt for each P0 subtask. If blocked by missing credentials, unavailable package/network, incompatible project state or an ambiguity that affects data safety, explain the blocker and continue with safe offline work where possible. Never fabricate test success.

## Product scope and design principles

DPRIV is a document workspace with a larger roadmap, but P0 is the mandatory text redaction workflow only. Future features are listed in `docs/FEATURE_BACKLOG.md`; recording a future feature is not permission to implement it now.

## Privacy and security rules

- P0 document text is processed locally in the browser by pure TypeScript functions.
- Never send raw document text or detected PII to a server, remote API, telemetry, analytics, console log, crash report or third-party AI provider.
- Do not create a server endpoint that scans or redacts P0 text.
- Never log document content, detected values, email addresses or phone numbers.
- Treat all pasted content as untrusted text. Render as text nodes; do not inject it as HTML.
- Validate inputs, offsets, finding IDs, and selection sets before redaction.
- Redaction must replace actual text content, not draw an overlay.
- Reject stale, overlapping, out-of-range or source-mismatched findings.
- Do not claim detection is exhaustive. The UI must say that users should review the findings.
- Do not claim legal compliance, complete anonymization or guaranteed privacy.
- Do not invent cryptography. P0 does not need encryption, authentication, cloud storage or blockchain.

## Engineering rules

- Inspect the repository before editing. Preserve working code and existing conventions where reasonable.
- Use TypeScript with strict settings. Avoid `any`; document any unavoidable exception.
- Keep the privacy engine pure, deterministic, dependency-light and independent of React/Next.js.
- Keep UI code separate from core detection/redaction logic.
- Export a single documented API consistent with `docs/P0_API_CONTRACT.md`.
- Use the repository's existing package manager. Do not create competing lockfiles.
- If the repository is empty, scaffold a minimal Next.js App Router + TypeScript + Tailwind project, with Vitest for unit tests. Do not add unnecessary services.
- Add tests for normal cases, repeated values, punctuation, malformed input, Unicode text, overlaps, empty text, large input limits and invalid/stale selections.
- Keep functions small and names descriptive.
- Run lint, typecheck, unit tests and build where configured. Report commands and results honestly.
- Do not silently change public function signatures. If a change is necessary, update the contract and tell both developers.
- Do not install a dependency unless it is needed for P0. Check licence and maintenance status before adding dependencies.

## Visual design rules (frontend owner)

Use `docs/DESIGN_SYSTEM.md` and `references/reference-ui.webp` as the source of truth.

- Style direction: clean, compact, professional desktop productivity / file-management application.
- Dark charcoal/graphite base, slate borders, high-contrast off-white text, restrained cobalt/blue actions, muted folder/file colours, teal/green success, amber warning and red destructive state.
- **Purple, violet, indigo, magenta and purple gradients are forbidden.**
- No neon glow, glassmorphism, oversize hero gradients, sci-fi/cyber aesthetic, gratuitous animation or decorative blobs.
- Use the same font, sidebar width, header height, spacing, border radius, table style, icon style and button style throughout.
- Use compact typography and information-dense layouts like the reference screenshot. Keep readable spacing; do not make every item a giant card.
- Use restrained animations only for interaction feedback (roughly 120–180 ms); respect reduced-motion settings.
- Do not copy Synapse branding, logos, labels or exact product content. Reuse only the design principles and layout density.
- Use realistic synthetic demo data only. Never use actual personal data from chat history.

## Collaboration rules

- Backend owner owns the privacy engine and shared contract.
- Frontend owner imports the real engine. Do not duplicate regex or redaction logic inside components.
- If the real engine is unavailable, stop and report the missing dependency; do not create a second implementation.
- Avoid editing files owned by the other workstream unless required for a documented integration fix.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## P1-D local vault boundary

When an explicitly requested encrypted-vault milestone is active, preserve the existing
document-service API and route all document persistence through its runtime storage adapter.
Use Web Crypto AES-256-GCM with fresh IVs and authenticated additional data; use a maintained
password KDF with documented parameters; never persist raw passwords, recovery keys or working
data keys. Plaintext migration must verify encrypted copies before deleting the old state, and
backup restore must authenticate and validate records before replacing local data. Browser
zeroization and deletion cannot be guaranteed and must be documented honestly. No cloud backup,
authentication, sharing or remote document processing is in scope.

## P1-E secure sharing boundary

When the explicitly requested P1-E milestone is active, preserve P0 through P1-D and use the
existing document service and vault runtime. Sharing must require an unlocked local vault, create
an independent random share key per document share, encrypt snapshots in the browser with
AES-256-GCM and fresh IVs, and keep share keys out of server payloads. Secret-link keys belong in
URL fragments only; password links use the documented PBKDF2-HMAC-SHA-256 600,000-iteration
wrapper. Supabase must remain configuration-dependent, use a private bucket and server-side
authorization/RLS. Never use fake users, fake remote data, plaintext document uploads, or claim
cross-device verification without configured manual testing. Recipient downloads and screenshots
cannot be remotely erased or prevented. Stop after P1-E; do not begin future collaboration,
zero-knowledge, Web3, cloud AI or post-quantum milestones.
