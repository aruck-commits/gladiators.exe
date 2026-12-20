# DPRIV — Two-Person Team Handoff

## Product

DPRIV is a privacy-first document workspace being built for INNOVI 2026 Problem Statement 5. Its longer-term vision includes creating, importing, digitizing, editing, analyzing, redacting, encrypting, storing and sharing documents. For the current competition milestone, both developers must finish the mandatory P0 text-redaction workflow before anything else.

## Ownership

### Arudra — backend/core engine
- P0 email and phone detection.
- Exact text offsets and occurrence IDs.
- Category counts.
- Validation and overlap handling.
- Individual-selection redaction.
- Safe `[REDACTED]` replacement.
- Engine tests and API contract.
- No server receives raw P0 document text.

### Teammate — frontend/UI
- Product shell and navigation.
- Workspace overview / start screen.
- Privacy Scan input screen.
- Original text highlights and individual findings list.
- Category counts and selection.
- Redacted output preview.
- Copy and local `.txt` download.
- Responsive layout, accessible states and frontend tests.

## Design reference

Use `references/reference-ui.webp`. The design should resemble a professional document/file-management application: compact left navigation, slim top toolbar, clear breadcrumb/actions, dense tables, small icons, tidy borders and consistent spacing.

Palette: graphite/charcoal, slate gray, off-white, restrained cobalt blue, teal/green success, amber warning, red error. **No purple/violet/indigo/magenta, no gradients, no glow, no glassmorphism and no over-animation.** Use one font and identical positioning across pages.

## Integration rule

The frontend imports and uses the core engine from the shared contract. It must never duplicate detection or redaction logic. The backend must not expose raw text through a remote endpoint.

## Merge sequence

1. Backend completes `backend/p0-core`, tests and merges to `main`.
2. Frontend pulls `main`, implements `frontend/p0-ui`, tests and merges to `main`.
3. Both developers test the entire P0 flow on `main`.
4. Report to Arudra and stop until he approves P1.
