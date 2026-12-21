# DPRIV P1-E — Secure Document Sharing

## Status

The local sharing implementation and the Supabase integration boundary are implemented and tested. A configured Supabase project is required for cloud sharing; this workspace has no Supabase credentials, so cross-device sharing has not been manually verified here. P1-D fresh-browser recovery also remains an outstanding verification item.

## Implemented behavior

- The owner must have the local DPRIV vault unlocked before a share can be created.
- A share is made from an in-memory document snapshot. The original local document is not changed.
- Each share receives an independent random 256-bit AES key and a fresh 96-bit AES-GCM IV.
- The encrypted snapshot is bound with authenticated additional data containing the share ID, document version, content type and schema version.
- Secret-link keys are placed only in the URL fragment (`#key=...`). The fragment is removed from browser history after client-side extraction and is never sent to the server.
- Password links wrap the share key with a separate PBKDF2-HMAC-SHA-256 derived key using 600,000 iterations and a unique salt. The password and raw share key are never sent to Supabase.
- Recipient email restrictions require a verified Supabase Auth identity and are checked on every access request. Recipients only ever see their own allowlist entry, never other recipients' addresses.
- VIEWER, COMMENTER, EDITOR and DOWNLOADER permissions are checked server-side. Owner operations include revocation, settings and activity history.
- Expiry and revocation are checked server-side. Expired shares are marked expired on the first rejected request. Revocation is terminal; an owner can re-activate an expired share by extending its expiry, but never a revoked one.
- Encrypted comments and encrypted editor revisions are supported. Editor writes use an expected-revision check and reject stale writes with a conflict (409) and remove any orphaned object.
- Optional recipient watermarks render in the local viewer. They are a deterrent only; screenshots and copied/decrypted content cannot be prevented by a browser.
- The UI includes login/signup, Share from the document editor, Shared by Me, Shared with Me, activity history and a recipient viewer. Without configuration it shows a configuration-required state and does not use fake remote data.

## Architecture and key flow

1. `createShare` obtains the selected document from the existing document service and requires `vaultRuntime` to be unlocked.
2. `src/lib/sharing/share-crypto.ts` creates the share key, snapshot ciphertext and encrypted metadata in the browser.
3. The Next.js route receives ciphertext and metadata only. It uploads the ciphertext to the private `dpriv-shares` Storage bucket and stores encrypted metadata, object references, recipient permissions and wrapper metadata in PostgreSQL.
4. On access, the server checks authentication, verified email allowlists, permission, expiry and revocation before returning ciphertext. Decryption happens in the recipient browser.
5. Owner share keys are stored locally only as ciphertext encrypted by the active P1-D vault key. A raw share key is not persisted in IndexedDB.

The server layer uses the official `@supabase/supabase-js` and `@supabase/ssr` packages. `src/lib/sharing/supabase.ts` provides two server-only adapters: a request-scoped client backed by the SSR cookie session (so PostgreSQL RLS applies in depth) for owner and self-scoped reads/writes, and a service-role client for operations with no user session (activity events, encrypted storage objects, invitation emails) after the route has completed its own authorization checks. Every sharing module is marked `server-only` or transitively imports it, so the service-role key cannot reach browser code.

## Security controls

- **Server-side authorization** on every route: verified account identity, owner or allowlist membership, permission level, expiry and revocation before any ciphertext is returned.
- **RLS in depth**: policies on all six sharing tables restrict reads/writes to the owner or an active allowlisted recipient; the `share_events`, `share_versions` and key-wrapper tables are reachable only through the server routes.
- **Private bucket**: `dpriv-shares` is a private bucket and deliberately has **no** `storage.objects` policies for anon/authenticated roles. All object access goes through the server-mediated routes, and object references must match `<shareId>/<revision>.json`. No public or signed storage URLs are ever issued.
- **Encrypted-only data model**: PostgreSQL stores ciphertext envelopes and opaque object paths. No document bodies, plaintext titles, raw share keys or passwords are stored in the database.
- **Rate limiting**: an in-memory hashed fixed-window limiter (`src/lib/sharing/rate-limit.ts`) guards login (10/5 min), signup (5/10 min), share creation (30/10 min), share access (60/min), comments and content writes (30/min). Identities are SHA-256 hashed; raw IP addresses and email addresses are never retained in limiter state. Limitation: this is per server instance; multi-instance deployments should also enable the hosting platform's edge rate limiting.
- **Strict headers**: `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a `Permissions-Policy` and a CSP without `unsafe-eval` or `object-src` (see `next.config.ts`). All sharing responses are `no-store`.
- **Input validation**: share IDs, object paths, encrypted envelopes, AAD bindings, comment bindings, recipient emails/permissions, expiry timestamps and wrapper KDF parameters are validated server-side; malformed JSON is a 400, not a 500.
- **No logging**: no sharing module logs to the console. Responses never include raw keys, passwords or plaintext content.

## Database and storage

Run `supabase/migrations/202612210001_secure_sharing.sql` in the target Supabase project. It creates `shares`, `share_recipients`, `share_key_wrappers`, `share_events`, `share_comments`, `share_versions` and the private Storage bucket `dpriv-shares`.

RLS policies restrict owner and authorized-recipient reads/writes. The service-role key is used only in server route handlers and is never exposed to browser code. PostgreSQL does not store document bodies, plaintext titles, raw share keys or passwords. Encrypted JSON envelopes and opaque object paths are stored instead.

Required variables are listed in `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.

## Threat model and limitations

- A compromised browser, malicious extension or injected script can access plaintext while the user is viewing it; the CSP and referrer policy reduce exposure but are not a hostile-browser boundary.
- Authorized recipients can screenshot, copy, photograph or retain decrypted content. Revocation cannot erase previously downloaded or decrypted copies.
- Secret links are bearer links. Anyone who obtains the complete link can use it unless recipient verification or password protection is also enabled.
- The share key is only delivered in the URL fragment (`#key=...`), which is never sent to the server. A recipient who only opens the "Shared with me" list entry (without the full link fragment) is told the link is incomplete and must use the complete link sent by the owner, or a password-protected share. This is an intentional property of key handling, not a server-side gap.
- Supabase Auth processes recipient email addresses. Document content remains client-side encrypted before storage upload.
- The current implementation is not real-time collaborative editing and does not provide CRDT conflict merging.
- No external security audit, FIPS certification or complete anonymization claim is made.
- Browser cache/zeroization guarantees are limited by the platform. Responses use `no-store`, but a browser cannot guarantee that every plaintext string is removed from memory.
- Cloud sharing is configuration-dependent and has not been end-to-end tested in this environment without Supabase credentials. Rate limiting is per process and not a distributed control.

## Manual verification (requires a configured Supabase project)

1. Create a Supabase project, run the migration, configure the three variables, and enable email/password Auth with email confirmation.
2. Start the app with `npm.cmd run dev`.
3. In browser profile A, create/unlock a local vault, create a document, sign in with a verified owner account, and use `Share`.
4. Test a secret-link share with no recipients in profile B. Confirm the fragment is removed after loading and the document decrypts locally.
5. Test a password share. Confirm the password is required and an incorrect password never reveals content.
6. Test an email-restricted share. Confirm an unlisted account is denied, then verify the invited email and confirm the invited account can open it.
7. Test VIEWER, COMMENTER, EDITOR and DOWNLOADER operations, including stale editor revisions.
8. Revoke a share and confirm a new access request is denied. Set a near expiry and confirm server-side expiry denial.
9. Confirm owner activity history records creation, access, view, download, comments, edits, permission changes and revocation.
10. Inspect Supabase Storage/Postgres and confirm only ciphertext/encrypted metadata is present.

## Verification in this workspace

- Server-layer tests: share lookup, expiry/revocation enforcement, recipient authentication and email allowlist, the full VIEWER/COMMENTER/EDITOR/DOWNLOADER/OWNER permission matrix, object storage boundary and event metadata (`tests/unit/sharing-server.test.ts`, 30 tests).
- Route-level tests: encrypted revisions with optimistic concurrency, encrypted comments with AAD binding, owner settings/revocation/reactivation, access/activity endpoints, share creation with invitations, session/logout, rate limiting (429 with Retry-After) and recipient privacy of the received list (`tests/unit/sharing-routes.test.ts`, 23 tests).
- Rate limiter tests (`tests/unit/sharing-rate-limit.test.ts`, 4 tests).
- Data-protection and schema tests: RLS presence without permissive bypass policies, no plaintext/key columns, server-only adapter boundaries, no service-role key in client code or public env, no console logging in sharing code, fragment-only key transport, no `dangerouslySetInnerHTML`, server-mediated object reads and strict HTTP headers (`tests/unit/sharing-data-protection.test.ts`, 13 tests).
- Crypto tests: snapshot encryption, AAD binding, password wrapping at 600,000 iterations, edited-revision re-encryption and watermark masking (`tests/unit/sharing.test.ts`).
- Full regression, typecheck, lint and production build results are reported with the completion of this milestone and were run against this exact code.
