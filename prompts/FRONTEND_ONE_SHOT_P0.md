# OpenCode One-Shot Prompt — Frontend/UI Owner (P0 Only)

You are the senior product frontend engineer working on DPRIV, a privacy-first document application for the INNOVI 2026 hackathon. The repository is `innovi`. You own the frontend and UI. Arudra owns the privacy/core engine.

## Your assignment

Build the complete P0 user interface for the mandatory INNOVI Problem Statement 5 text-redaction workflow and wire it to Arudra's real local TypeScript privacy engine. Work through the full P0 task in this run: inspect the repository, build the app shell and P0 screens, connect the engine, add UI/integration tests, run checks, report and stop. Do not merely output a plan. Do not ask the user for another prompt for each P0 screen.

## Read first

Read:
- `AGENTS.md`
- `docs/P0_ARCHITECTURE.md`
- `docs/P0_API_CONTRACT.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/FEATURE_BACKLOG.md`
- `references/reference-ui.webp`
- `docs/P0_BACKEND_REPORT.md` if it exists

The design system and screenshot are mandatory. If the real privacy engine is not yet present, do not invent a second detector or redaction implementation. Build only the UI shell and typed integration boundary, then stop and report the missing backend dependency. Once Arudra's P0 branch is merged into `main`, pull it and continue with the actual engine.

## Visual reference — follow closely

The supplied Synapse screenshot shows the intended direction: compact desktop productivity/file-management software, narrow left navigation, slim top bar, breadcrumb/search/actions, folder tiles where appropriate, compact tables, clear row separators, small icons and clean information hierarchy.

This is NOT a request for a monochrome-only interface and NOT a request for a purple/cyber/neon interface.

Use these exact rules:
- Dark graphite/charcoal surfaces and slate borders.
- Off-white primary text and muted gray secondary text.
- Restrained cobalt/blue for primary actions and active navigation.
- Muted teal/green for successful/sanitized states.
- Amber for warnings or review-required states.
- Red only for destructive actions/errors.
- Small muted blue, teal, gold and red file-type/folder icons are okay.
- **Absolutely no purple, violet, indigo, magenta or lavender** — not in buttons, icons, gradients, badges, charts, hover states or branding.
- No gradients, glowing borders, neon, glassmorphism, sci-fi motifs or oversized decorative art.
- No gratuitous animation. Use only short 120–180 ms interaction transitions and respect reduced motion.
- Keep fonts, sidebar width, header height, spacing, icon family, button styles, table design and component positions consistent across all screens.
- Use Inter consistently (with a system sans-serif fallback).
- Use Lucide-style outline icons consistently; no random emoji in the product UI.
- Do not copy Synapse's brand name/logo or text. Reproduce the practical layout language, not its identity.

Read `docs/DESIGN_SYSTEM.md` for colour tokens, dimensions and shared components.

## P0 screens to implement now

Build only these P0 screens/states, with real working behaviour:

1. **Workspace overview / start screen**
   - DPRIV logo/wordmark (text-based is fine), compact left sidebar, top header with breadcrumbs/search placeholder only if functional, account/help affordances only if functional.
   - A clean “Your documents, your privacy” workspace intro.
   - One prominent “New privacy scan” action that opens the P0 scan workspace.
   - A concise explanation of the P0 function; no fake stats or fake documents.

2. **Privacy Scan workspace — input state**
   - Large, readable text area to paste/type document content.
   - Input character count and clear input action.
   - “Scan text” primary action.
   - Helpful placeholder with clearly synthetic sample text; do not use any real person's data.
   - Empty and oversized-input errors are clear and accessible.

3. **Privacy Scan results state**
   - Display the original text with email and phone findings highlighted at the exact offsets returned by the engine.
   - Show category counts for emails and phone numbers.
   - Show every finding as an individual selectable row with category and text value.
   - Each individual occurrence can be selected/deselected.
   - Show selected count and a clear “Redact selected” action.
   - Include “Scan again” and “Clear” actions only if they work.

4. **Redacted output state**
   - Show final redacted text and a clear original/redacted comparison.
   - Show how many findings were redacted and how many remain unredacted.
   - “Copy redacted text” must actually write to clipboard and display success/error feedback.
   - “Download .txt” must create a local UTF-8 text download; it must not upload content.
   - Allow user to return to results and change selection without losing the original input.

5. **Required states**
   - Empty input, scanning, no findings, findings detected, selection updated, redaction complete, copied, downloaded, validation error and unexpected error.

## P0 engine integration

Import the real functions and types from the exact path in `docs/P0_API_CONTRACT.md` (expected alias: `@/lib/privacy-engine`).

- Call `scanText(inputText)` when the user activates Scan.
- Use the returned `findings` and `counts`; never redo email/phone detection in the UI.
- Render text highlights using safe React text nodes/segments. Never use `dangerouslySetInnerHTML` for pasted content.
- Call `redactText({ sourceText, findings, selectedFindingIds })` for redaction.
- Use the returned `redactedText`; never implement replacement with ad hoc regex in React.
- Keep the source text, findings, selected IDs and redaction result in well-defined state.
- Clear stale findings when source text changes. The engine must reject stale findings too; frontend state checks are not the security boundary.
- Do not send source text or finding values to any server, API, database, analytics or console logs.

## Shared product shell

Keep the sidebar and top bar consistent on the overview and Privacy Scan screens. Use the navigation structure below only where it does not create fake functionality:
- Overview
- Documents (planned; do not create a fake working file library in P0)
- Privacy Scan (P0 active)
- Scan & Digitize (planned; no OCR in P0)
- Shared (planned)
- Vault (planned)
- Settings (planned)

Planned entries may be disabled with a subtle “Later” label or omitted. Do not make dead links that pretend to work.

## Responsive and accessible requirements

- Desktop first, with a stable compact sidebar matching the reference.
- On tablet/mobile collapse sidebar into a drawer.
- Text input, findings list and output must remain usable at narrow widths.
- Proper labels, focus states, keyboard selection, semantic buttons and accessible contrast.
- Respect `prefers-reduced-motion`.
- No layout shift when findings/results appear.

## Files and ownership

You own:
- `src/app/**` (frontend routes and layout)
- `src/components/**`
- `src/features/privacy-scan/**`
- `src/styles/**` / UI theme files
- frontend tests under `tests/e2e/**` or equivalent
- `docs/P0_FRONTEND_REPORT.md`

Do not alter the privacy engine, its regexes or redaction logic. Do not change shared API function signatures without coordinating with Arudra.

## Full planned feature set — record, do not implement before P0 merge

The eventual UI/product roadmap includes:
- Document creation and rich-text editing; autosave; folders; search and filters; version history; imports/exports; trash and restore.
- OCR from images/PDFs; layout reconstruction; OCR correction; multipage scans; Indian-language OCR.
- Name, address, government ID, financial-information, password, API-key and secret detection; metadata inspection; image privacy scanning; custom rules; bulk redaction; custom replacement labels; permanent PDF redaction and verification.
- Natural-language AI redaction instructions and local AI.
- Local storage, encrypted vault, encrypted cloud backup, portable backup, recovery and passkeys.
- Secure links, email allowlists, password protection, granular permissions, expiry, revocation, watermarks, access history and collaboration.
- Activity timeline, mobile responsiveness, light/dark themes, subtle animations and keyboard accessibility.
- Research/future: ML-KEM, X-Wing, IPFS, Semaphore, Bandada, VOPRF, DID/ENS, OpenFHE, OpenDP and blockchain integrity proofs.

Keep these ideas in the backlog and, if useful, record proposed future routes in a document. Do not implement or create fake working screens for these features before P0 is merged and Arudra approves the next phase.

## Strict stop condition

When the P0 UI is integrated with the real backend engine and all P0 checks pass:
1. Run lint, typecheck, tests and production build.
2. Manually verify the full P0 user flow in a browser.
3. Write `docs/P0_FRONTEND_REPORT.md` with screenshots/route list, files changed, actual test command output, known issues and engine integration details.
4. Commit on `frontend/p0-ui` (create branch if appropriate) and push. Do not force-push.
5. Stop. Do not implement P1 or future pages. Wait for Arudra to confirm both P0 branches are merged and explicitly approve continuation.

## Final report

Report P0 status, screens implemented, files changed, engine functions used, commands and results, branch/commit, unresolved blockers, and explicitly say: “Stopped at P0 gate; no P1 features implemented.”
