# DPRIV — Privacy-First Document Redaction & Protection

**Intelligent document redaction and privacy protection tool**
Built by **Gladiators.exe** for **INNOVI 2026** (Problem Statement 5)

🌐 **Live:** [dpriv.vercel.app](https://dpriv.vercel.app)

DPRIV finds sensitive data inside your documents — names, emails, phone numbers, IDs, addresses — and permanently removes it. Redacted PDFs stay searchable and selectable, so a document is only as private as it needs to be, never less.

---

## Why DPRIV

Most redaction tools paint a black box over text and hope for the best. The text underneath usually survives — copy it, search it, and it comes right back. DPRIV removes the underlying content instead of hiding it, then verifies nothing sensitive is left behind.

- **Nothing is partially redacted.** If a page cannot be fully processed, DPRIV fails closed and tells you — it never ships a half-redacted file.
- **Text stays usable.** Image-region redaction preserves the text layer, so redacted PDFs remain searchable and selectable.
- **Everything runs in your browser.** Document parsing, OCR, and redaction happen client-side. Your files never touch a server.

---

## Features

### Redact PDF
Upload a PDF and redact sensitive content two ways:
- **Text redaction** — detects and permanently removes PII from the text layer
- **Image redaction** — paints over scanned regions while keeping the remaining text layer intact and searchable

Handles damaged PDFs (broken xref tables are repaired in-place before processing) and downloads a clean, verified result.

### Privacy Scan
Scans any document for sensitive entities with an on-device detection engine:
- Names, email addresses, phone numbers, dates, addresses, IDs, and more
- **Custom redaction values** — type your own string (an email, a phone number, a project codename, a phrase) and redact exactly that
- Per-match review before anything is removed

### Scan & Digitize (OCR)
Turn scanned or image-based PDFs into real, searchable text using **PaddleOCR** running locally in the browser. No third-party OCR API sees your document.

### Encrypted Vault
Store documents in an encrypted local vault protected by a passphrase you alone hold. The vault locks itself; unlocking is required before any document can be shared.

### Secure Sharing
Share an end-to-end encrypted document via link or recipient:
- AES-GCM encrypted payloads — the server only ever stores ciphertext and metadata
- Key wrapping with **PBKDF2** (600,000 iterations, SHA-256) so a share key is never stored in the clear
- Secret links, password-protected shares, expiry, revocation, watermarks, and permission levels (Viewer / Commenter / Editor / Downloader)
- Full audit trail of share activity
- Row-Level Security on every table — even a leaked API key cannot read another user's shares

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js](https://nextjs.org) (App Router) + React + TypeScript |
| PDF engine | `pdf-lib` + `pdfjs-dist` (with custom xref repair) |
| OCR | `@paddleocr/paddleocr-js` — in-browser, no cloud |
| Auth & data | Supabase (Auth, Postgres with RLS, Storage) |
| Crypto | Web Crypto API — AES-GCM, PBKDF2 (600k / SHA-256) |
| Tests | Vitest |

---

## Getting Started

### Prerequisites
- Node.js 20+
- npm

### 1. Install

```bash
git clone https://github.com/aruck-commits/gladiators.exe.git
cd gladiators.exe
npm install
```

### 2. Configure environment

Copy the example env file and fill in your Supabase project values:

```bash
cp .env.example .env.local
```

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

> `SUPABASE_SERVICE_ROLE_KEY` is server-only. Never import it into client code — the codebase enforces this with `server-only`.

### 3. Create the database schema

Run the contents of `supabase/migrations/202612210001_secure_sharing.sql` in the Supabase SQL Editor. It creates the sharing tables, RLS policies, and the encrypted-share storage bucket.

### 4. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run the full test suite |

**Test suite: 340 tests across 38 files — all green.**

---

## Project Structure

```
src/
├── app/                  # Routes (App Router) + API routes
│   ├── redact-pdf/       # PDF redaction workspace
│   ├── privacy-scan/     # Privacy scan workspace
│   ├── scan-and-digitize/# OCR workspace
│   ├── vault/            # Encrypted vault
│   ├── sharing/          # Secure sharing
│   └── api/              # Server routes (auth, shares, documents)
├── features/             # Feature modules
│   ├── pdf-redact/       # Redaction UI
│   ├── privacy-scan/     # Scan UI
│   ├── ocr/              # OCR UI
│   ├── vault/            # Vault UI
│   ├── sharing/          # Sharing UI
│   └── documents/        # Document management
├── lib/
│   ├── pdf-redaction/    # PDF parse, xref repair, redaction engine
│   ├── privacy-engine/   # PII detection (names, emails, phones, …)
│   ├── sharing/          # Crypto + Supabase server layer
│   ├── vault/            # Vault runtime
│   └── security/         # CSP and security headers
supabase/
└── migrations/           # Database schema + RLS policies
tests/                    # Vitest suites
docs/                     # Architecture & report documents
```

---

## Security Model

- **Client-side processing** — documents are parsed, scanned, and redacted in the browser. No upload, no server-side copies.
- **Fail-closed redaction** — a page that cannot be fully redacted is reported as an error, never returned as a result.
- **Encryption in transit and at rest** — share payloads are AES-GCM encrypted in the browser; only ciphertext reaches the database.
- **Key derivation** — share keys are wrapped with PBKDF2 at 600,000 iterations of SHA-256, making brute-force infeasible.
- **Defense in depth** — Postgres Row-Level Security backs every API authorization check, so a bad key or missed check still cannot leak data.
- **Strict CSP** — a Content-Security-Policy is enforced in all environments.

---

## Team

**Gladiators.exe** — SIES College of Engineering, Nerul (TY B.Sc.IT)

- Arudra Gamidi — T.24.147
- Saiganesh Pandeti — T.24.75

---

## License

MIT — see [LICENSE](LICENSE).
