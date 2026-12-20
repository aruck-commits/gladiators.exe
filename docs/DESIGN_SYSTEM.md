# DPRIV Design System — Source of Truth

## Reference

Use `references/reference-ui.webp` as the visual reference. It is a compact desktop productivity/file-management interface with a narrow left sidebar, small top header, breadcrumb/search/actions, folder tiles, a dense sortable file table, small avatars, restrained icons and clear information hierarchy.

Do not copy Synapse's product name, logo, wording or exact branding. Borrow only the clean layout, compactness and practical productivity-app feel.

## Overall direction

- Professional, clean, compact, straightforward desktop application.
- Dark graphite interface as the default for the hackathon build.
- The app should feel like a well-made productivity/workspace product, not a crypto landing page or sci-fi security dashboard.
- Use colour only to convey actions, file types or statuses.
- Keep a consistent left sidebar, top bar, content alignment, type scale, border treatment and spacing across every page.

## Forbidden styling

- No purple, violet, indigo, magenta or lavender anywhere.
- No purple gradients, glows or accents.
- No neon, glassmorphism, glowing blobs, sci-fi imagery or oversized decorative gradients.
- No giant marketing cards or excessive whitespace in the application workspace.
- No excessive animations, bouncing, parallax or animated backgrounds.

## Suggested colour tokens

```css
:root {
  --app-bg: #1f2226;
  --sidebar-bg: #191c20;
  --panel-bg: #24282d;
  --panel-raised: #2a2f35;
  --panel-hover: #30363d;
  --border: #363d45;
  --border-subtle: #2d333a;
  --text-primary: #f2f4f6;
  --text-secondary: #aeb6bf;
  --text-muted: #7f8994;
  --primary: #4b8bd8;
  --primary-hover: #3979c7;
  --primary-soft: #203953;
  --success: #36a879;
  --success-soft: #1e3a30;
  --warning: #d3a04d;
  --warning-soft: #40331f;
  --danger: #d96666;
  --danger-soft: #442629;
  --info: #65a9d6;
  --focus-ring: #83b7ef;
}
```

Muted folder/file type colours are allowed: muted blue, teal, gold/yellow and red for file formats. Do not use purple for folder icons, badges or charts.

## Typography

- Use Inter consistently, with a sans-serif system fallback.
- Keep body text compact but readable (typically 13–14 px in dense tables; 14–15 px for general content).
- Page titles approximately 22–26 px; section titles 15–18 px.
- Use medium/semibold weights for labels and headings; avoid excessive bold.
- No decorative display fonts, letter-spacing gimmicks or all-caps headings everywhere.

## Layout

- Desktop sidebar: approximately 190–220 px, fixed width, full-height.
- Top bar: approximately 56–64 px high.
- Main content: consistent left/right padding, approximately 24–32 px.
- Use breadcrumbs in the main header when appropriate.
- Use compact folder tiles above tables where a file-library view is appropriate.
- Prefer dense table rows with clear column headings, subtle dividers, hover state, file type indicators and small action menus.
- Keep actions in consistent positions across pages.
- On narrower screens, collapse the sidebar into a drawer and make tables scroll or convert to readable cards.

## Shared components

- AppShell, Sidebar, TopBar, Breadcrumbs, SearchField, PageHeader.
- PrimaryButton, SecondaryButton, IconButton, StatusBadge, FileTypeIcon.
- DataTable, FolderTile, EmptyState, InlineNotice, ConfirmDialog, Toast.
- PrivacyFindingRow, HighlightedText, CategoryCount, OriginalRedactedComparison.

## P0 screen layout

- Workspace overview: small welcome/title area, concise description, one prominent “New privacy scan” action, and a compact recent activity area only if backed by real local state.
- Privacy Scan: page header and breadcrumb; large text input panel; scan action; after scanning, original text with inline highlights on the left/center and findings list/counts in a clear adjacent panel; after selection, show redacted preview and copy/download controls.
- Avoid making a fake folder/document management experience functional in P0. If future navigation items are shown, label them “Planned” or leave them out; do not create dead buttons.

## Interactions and animation

- Hover/focus transitions approximately 120–180 ms.
- Subtle row hover, button hover, dropdown and panel state transitions only.
- Respect `prefers-reduced-motion`.
- All actions must have working behavior or be visibly disabled with an explanation.
- Maintain keyboard focus and accessible contrast.
