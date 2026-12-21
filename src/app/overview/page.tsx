import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  LockKeyhole,
  ScanLine,
  ScanSearch,
  Search,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { CapabilityStrip } from "@/components/ui/CapabilityStrip";
import { FolderGlyph } from "@/components/ui/FolderGlyph";
import { HeroRedactionDemo } from "@/components/ui/HeroRedactionDemo";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { VaultProtectionStack } from "@/components/ui/VaultProtectionStack";

const quickNav = [
  { label: "Overview", href: "/overview", active: true },
  { label: "Documents", href: "/documents", active: false },
  { label: "Scan", href: "/privacy-scan", active: false },
  { label: "Vault", href: "/vault", active: false },
  { label: "Share", href: "/sharing", active: false },
];

const steps = [
  {
    title: "Bring in a document",
    body: "Paste text into Privacy Scan, open a local TXT or Markdown file, or extract text from an image or PDF in the browser.",
  },
  {
    title: "Review what was found",
    body: "Inspect highlighted values, categories and confidence. Filter findings, add custom phrases or apply a local rule policy.",
  },
  {
    title: "Redact and export",
    body: "Choose exactly what to hide, replace real text with [REDACTED] or custom labels, then copy or download the result locally.",
  },
];

const sharingLinks = [
  { label: "Shared by Me", href: "/sharing" },
  { label: "Shared with Me", href: "/shared-with-me" },
];

const redactionPreview = [
  {
    category: "EMAIL",
    tone: "border-primary/30 bg-primary-soft text-primary",
  },
  {
    category: "PHONE",
    tone: "border-success/30 bg-success-soft text-success",
  },
  {
    category: "PAN",
    tone: "border-warning/35 bg-warning-soft text-warning",
  },
] as const;

export default function OverviewPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-7">
      {/* Editorial hero */}
      <section
        aria-labelledby="overview-hero-heading"
        className="relative isolate overflow-hidden rounded-[28px] border border-line bg-[#f6ecd9] shadow-[0_22px_55px_-28px_rgba(52,36,12,0.45)]"
      >
        {/* Corner shapes and paper grain — purely decorative, kept clear of copy */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="dpriv-grid-bg absolute inset-0 opacity-50" />
          <div className="absolute -left-16 -top-20 size-44 rounded-br-full bg-primary" />
          <div className="absolute -right-14 -top-20 size-44 rounded-bl-full bg-[#efd39d]" />
          <div className="absolute -right-20 top-[44%] size-64 rounded-full bg-accent/90" />
          <div className="absolute -bottom-24 -left-14 size-56 rounded-full bg-[#e3d3b2]" />
          <div className="absolute bottom-8 left-[38%] size-24 rounded-full bg-primary/10 blur-2xl" />
        </div>

        <div className="relative px-6 pb-10 pt-6 sm:px-10 sm:pb-12 sm:pt-8 lg:px-14">
          {/* Floating quick-nav pill */}
          <nav aria-label="Quick navigation" className="flex justify-center">
            <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-line bg-panel/95 p-1.5 shadow-[0_10px_28px_-14px_rgba(52,36,12,0.45)] backdrop-blur">
              <span aria-hidden="true" className="flex shrink-0 items-center gap-1 pl-2 pr-2.5">
                <span className="size-1.5 rounded-full bg-accent" />
                <span className="size-1.5 rounded-full bg-primary" />
                <span className="size-1.5 rounded-full bg-line-strong" />
              </span>
              {quickNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[12.5px] transition-colors ${
                    item.active
                      ? "bg-primary-soft font-semibold text-ink"
                      : "font-medium text-ink-secondary hover:bg-panel-hover/70 hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/privacy-scan"
                aria-label="Open Privacy Scan"
                className="ml-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-panel-raised text-ink-secondary hover:bg-panel-hover hover:text-ink"
              >
                <Search className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </nav>

          {/* Headline + supporting copy */}
          <div className="mt-10 grid items-end gap-7 sm:mt-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-10">
            <div className="lg:pl-10">
              <h1
                id="overview-hero-heading"
                className="font-display text-[44px] font-semibold leading-[0.95] tracking-[-0.02em] text-ink sm:text-[60px] lg:text-[76px]"
              >
                <span className="block">Private documents,</span>{" "}
                <span className="relative inline-block italic text-accent">
                  done right.
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 320 18"
                    preserveAspectRatio="none"
                    className="absolute -bottom-2 left-0 h-3 w-full text-accent sm:-bottom-3"
                    fill="none"
                  >
                    <path
                      d="M5 12C72 5 164 4 236 8c28 2 54 4 79 3"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
            </div>

            <div className="lg:border-l lg:border-ink/15 lg:pl-8">
              <p className="max-w-md text-[16.5px] leading-7 text-ink-secondary sm:text-[17.5px]">
                Scan, redact, encrypt and share your documents — on your terms. Text stays in
                this browser until you choose to share it.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link
                  href="/documents"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-primary bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(28,63,148,0.9)] hover:border-primary-hover hover:bg-primary-hover active:translate-y-px"
                >
                  Open workspace
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/privacy-scan"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-panel/90 px-5 py-2.5 text-[13px] font-semibold text-ink shadow-[0_8px_20px_-14px_rgba(52,36,12,0.5)] hover:border-line-strong hover:bg-panel active:translate-y-px"
                >
                  <ScanSearch className="size-4 text-primary" aria-hidden="true" />
                  Run a privacy scan
                </Link>
              </div>
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success-soft/80 px-2.5 py-1 text-[11.5px] font-medium text-success">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Runs locally — no server receives your text
              </p>
            </div>
          </div>

          {/* Before / after paper documents */}
          <div className="mt-10 sm:mt-12">
            <HeroRedactionDemo />
          </div>
        </div>
      </section>

      <CapabilityStrip />

      {/* Workspace tools */}
      <section aria-labelledby="workspace-tools-heading">
        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-strong">
              Everything in one place
            </p>
            <h2
              id="workspace-tools-heading"
              className="mt-0.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.01em] text-ink"
            >
              Workspace tools
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-ink-muted">
            <Share2 className="mr-0.5 size-3.5 text-primary" aria-hidden="true" />
            <span className="mr-0.5">Sharing</span>
            {sharingLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-1.5 py-1 font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="grid gap-3.5 md:grid-cols-6">
          {/* Primary tool: Privacy Scan */}
          <Link
            href="/privacy-scan"
            className="dpriv-card-shadow group relative overflow-hidden rounded-2xl border border-line bg-panel p-5 hover:-translate-y-0.5 hover:border-primary/45 sm:p-6 md:col-span-4"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-primary/70 to-accent"
            />
            <div className="flex h-full flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div className="max-w-sm">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-primary/25 bg-primary-soft text-primary">
                  <ScanSearch className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-display text-[23px] font-semibold leading-tight text-ink">
                  Privacy Scan &amp; Redaction
                </h3>
                <p className="mt-1.5 text-[13px] leading-5 text-ink-secondary">
                  Detect emails, phone numbers, IDs, financial data and custom rules with exact
                  offsets, then replace real text locally.
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary group-hover:text-ink">
                  Launch scanner
                  <ArrowUpRight
                    className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>

              <div
                aria-hidden="true"
                className="w-full max-w-[236px] shrink-0 space-y-2 rounded-xl border border-line-subtle bg-app-bg p-3 font-mono text-[11.5px]"
              >
                {redactionPreview.map((row) => (
                  <div
                    key={row.category}
                    className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 font-semibold ${row.tone}`}
                  >
                    <span>{row.category}</span>
                    <span className="font-normal text-ink-muted">→ [REDACTED]</span>
                  </div>
                ))}
              </div>
            </div>
          </Link>

          {/* Vault & sharing: spans both rows on desktop */}
          <Link
            href="/vault"
            className="dpriv-card-shadow group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-panel p-5 hover:-translate-y-0.5 hover:border-success/45 md:col-span-2 md:row-span-2"
          >
            <div>
              <div className="flex items-start justify-between">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-warning/30 bg-warning-soft text-warning">
                  <LockKeyhole className="size-5" aria-hidden="true" />
                </span>
                <ArrowUpRight
                  className="size-4 text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                  aria-hidden="true"
                />
              </div>
              <h3 className="mt-4 font-display text-[21px] font-semibold leading-tight text-ink">
                Encrypted Vault &amp; Sharing
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-5 text-ink-secondary">
                Encrypt files at rest, keep a recovery key, and share encrypted snapshots through
                expiring links.
              </p>
            </div>

            <div className="my-4" aria-hidden="true">
              <VaultProtectionStack />
            </div>

            <div className="flex items-center justify-between border-t border-line-subtle pt-3 text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-success">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Protected locally
              </span>
              <span className="font-semibold text-primary group-hover:text-ink">
                Open vault
              </span>
            </div>
          </Link>

          {/* Documents */}
          <Link
            href="/documents"
            className="dpriv-card-shadow group relative overflow-hidden rounded-2xl border border-line bg-panel p-5 hover:-translate-y-0.5 hover:border-primary/45 md:col-span-2"
          >
            <div className="flex items-start justify-between">
              <div className="flex -space-x-4" aria-hidden="true">
                <FolderGlyph
                  color="amber"
                  className="h-9 w-11 -rotate-6 transition-transform group-hover:-rotate-12"
                />
                <FolderGlyph
                  color="blue"
                  className="h-9 w-11 rotate-3 transition-transform group-hover:rotate-6"
                />
                <FolderGlyph
                  color="teal"
                  className="h-9 w-11 -rotate-2 transition-transform group-hover:translate-x-1"
                />
              </div>
              <ArrowUpRight
                className="size-4 text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                aria-hidden="true"
              />
            </div>
            <h3 className="mt-4 font-display text-[19px] font-semibold leading-tight text-ink">
              Documents &amp; Folders
            </h3>
            <p className="mt-1.5 text-[12.5px] leading-5 text-ink-secondary">
              Organize TXT and Markdown notes locally with autosave, Markdown preview and version
              history.
            </p>
            <span className="mt-3 inline-flex text-[12px] font-semibold text-primary group-hover:text-ink">
              Open library
            </span>
          </Link>

          {/* OCR */}
          <Link
            href="/scan-and-digitize"
            className="dpriv-card-shadow group relative overflow-hidden rounded-2xl border border-line bg-panel p-5 hover:-translate-y-0.5 hover:border-info/45 md:col-span-2"
          >
            <div className="flex items-start justify-between">
              <div
                className="relative h-11 w-14 overflow-hidden rounded-lg border border-info/30 bg-app-bg p-1.5"
                aria-hidden="true"
              >
                <div className="space-y-1 opacity-60">
                  <div className="h-1 w-8 rounded-full bg-info/70" />
                  <div className="h-1 w-10 rounded-full bg-line-strong/60" />
                  <div className="h-1 w-6 rounded-full bg-line-strong/60" />
                  <div className="h-1 w-9 rounded-full bg-line-strong/60" />
                </div>
                <div className="absolute inset-x-1.5 top-1/2 h-px bg-accent" />
              </div>
              <ArrowUpRight
                className="size-4 text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                aria-hidden="true"
              />
            </div>
            <h3 className="mt-4 font-display text-[19px] font-semibold leading-tight text-ink">
              Scan &amp; Digitize
            </h3>
            <p className="mt-1.5 text-[12.5px] leading-5 text-ink-secondary">
              Extract editable text from PNG, JPEG, WEBP and PDF files directly in the browser.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-info group-hover:text-ink">
              <ScanLine className="size-3.5" aria-hidden="true" />
              Digitize file
            </span>
          </Link>
        </div>
      </section>

      {/* Workflow steps */}
      <section aria-labelledby="how-it-works">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-strong">
          Three calm steps
        </p>
        <h2
          id="how-it-works"
          className="mb-3.5 mt-0.5 font-display text-[26px] font-semibold leading-tight tracking-[-0.01em] text-ink"
        >
          How privacy redaction works
        </h2>
        <ol className="grid gap-3.5 md:grid-cols-3">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="dpriv-card-shadow rounded-2xl border border-line bg-panel p-5"
            >
              <div className="flex items-baseline gap-3">
                <span
                  aria-hidden="true"
                  className="font-display text-[30px] font-semibold italic leading-none text-accent"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="font-display text-[18px] font-semibold leading-snug text-ink">
                  {step.title}
                </h3>
              </div>
              <p className="mt-2.5 text-[12.5px] leading-5 text-ink-secondary">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <InlineNotice tone="warning">
        <span className="inline-flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 hidden size-4 shrink-0 text-success" aria-hidden="true" />
          <span>
            Automated detection is <strong className="font-semibold text-ink">not exhaustive</strong>.
            Pattern-based scanning can miss sensitive details or flag false positives. Always review
            every finding and the final output yourself before sharing.
          </span>
        </span>
      </InlineNotice>
    </div>
  );
}
