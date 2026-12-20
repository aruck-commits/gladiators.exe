# DPRIV — P0 Build Pack

**Team:** Gladiators.exe  
**Repository:** `innovi`  
**Product working name:** DPRIV  
**Build target:** INNOVI 2026, Problem Statement 5 — Intelligent Document Redaction and Privacy Protection Tool

This pack gives the two developers one shared specification. It deliberately separates the college's mandatory P0 workflow from the larger DPRIV product vision.

## Read these files first

1. `AGENTS.md` — persistent rules for both OpenCode sessions.
2. `docs/P0_ARCHITECTURE.md` — what is being built for P0 and where processing happens.
3. `docs/P0_API_CONTRACT.md` — the exact interface between the UI and the privacy engine.
4. `docs/DESIGN_SYSTEM.md` — the visual system based on the supplied Synapse reference screenshot.
5. `docs/FEATURE_BACKLOG.md` — all ideas retained for later phases. Nothing in this file authorizes starting P1 before P0 is merged.
6. `prompts/BACKEND_ONE_SHOT_P0.md` — Arudra's one-shot backend/core-engine prompt.
7. `prompts/FRONTEND_ONE_SHOT_P0.md` — the friend's one-shot P0 UI prompt.

Reference image: `references/reference-ui.webp`.

## Two-person workflow — follow this order

### Step 1 — Backend/core owner (Arudra)

- Open the `innovi` repository in OpenCode.
- Ensure the files in this pack are at the repository root / in their documented folders.
- Create branch `backend/p0-core` from the current shared base.
- Paste the complete contents of `prompts/BACKEND_ONE_SHOT_P0.md` once.
- OpenCode must implement the P0 privacy engine, its tests, the shared types and the API contract. It must not start P1.
- Run the tests, commit and push the branch.
- Merge `backend/p0-core` into `main` only after reviewing the diff and passing tests.

### Step 2 — Frontend owner (friend)

- Pull the updated `main` after the backend P0 merge.
- Create branch `frontend/p0-ui` from the updated `main`.
- Paste the complete contents of `prompts/FRONTEND_ONE_SHOT_P0.md` once.
- OpenCode must build the P0 UI and connect it to the real shared engine from `@/lib/privacy-engine` (or the exact exported path recorded in the contract). It must not reimplement detection or redaction in React.
- Run frontend and integration tests, commit and push the branch.
- Merge `frontend/p0-ui` into `main` after reviewing the diff and passing tests.

### Step 3 — P0 integration gate (both developers)

On `main`, run the complete test suite and verify the entire P0 workflow in the browser:

1. Enter/paste text.
2. Scan for emails and phone numbers.
3. View highlighted findings and category counts.
4. Select individual findings.
5. Apply redaction.
6. View the modified text.
7. Copy and download the redacted output.

**STOP HERE.** Both developers must report the P0 result to Arudra. Do not start OCR, AI, storage, encryption, cloud, sharing, collaboration or any P1/future implementation until Arudra explicitly approves the next phase.

## Important interpretation of “backend”

For P0, the sensitive document text must stay in the browser. Therefore the backend owner's main deliverable is the TypeScript privacy engine, shared types, validation and tests — not a server endpoint that receives raw text. The UI imports and calls the engine locally. Do not create a remote API for scanning or redacting P0 text.

## Do not do these things

- Do not add purple, violet, indigo, magenta or neon-purple accents.
- Do not copy the Synapse product name, logo or exact branding. Use its layout language as inspiration only.
- Do not build fake buttons, fake encryption, fake AI, fake access control or decorative-only screens.
- Do not send raw document text to a server, analytics service, logging service or external AI provider.
- Do not claim perfect PII detection, legal compliance, guaranteed anonymization or screenshot prevention.
- Do not add P1 just because OpenCode has finished one task early. Stop at the P0 gate.
