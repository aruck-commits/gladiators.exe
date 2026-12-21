import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  LockKeyhole,
  ScanLine,
  ScanSearch,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { CapabilityStrip } from "@/components/ui/CapabilityStrip";
import { FolderGlyph } from "@/components/ui/FolderGlyph";
import { HeroRedactionDemo } from "@/components/ui/HeroRedactionDemo";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { VaultProtectionStack } from "@/components/ui/VaultProtectionStack";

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

export default function OverviewPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Overview hero: one clear primary action, one synthetic scan preview. */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-panel p-6 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="dpriv-grid-bg pointer-events-none absolute inset-y-0 right-0 hidden w-[56%] opacity-70 [mask-image:linear-gradient(to_left,black,transparent)] lg:block"
        />

        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-success/35 bg-success-soft/85 px-3 py-1 text-[11.5px] font-medium text-success">
              <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
              Runs locally — no server receives your text
            </div>

            <h1 className="mt-4 text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[40px] lg:text-[44px]">
              <span className="block">Your documents,</span>
              <span className="block text-focus-ring">your privacy.</span>
            </h1>

            <p className="mt-4 max-w-xl text-[14.5px] leading-6 text-ink-secondary">
              Draft, digitize, redact and vault sensitive documents in one local workspace. Your
              text stays in this browser until you choose to share it.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/privacy-scan"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-primary bg-primary px-4 py-2.5 text-[13px] font-semibold text-[#0f141a] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] hover:border-primary-hover hover:bg-primary-hover active:translate-y-px"
              >
                <ScanSearch className="size-4" aria-hidden="true" />
                New privacy scan
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/documents"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-panel-raised px-4 py-2.5 text-[13px] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:border-[#434c58] hover:bg-panel-hover active:translate-y-px"
              >
                <FileText className="size-4" aria-hidden="true" />
                Open documents
              </Link>
            </div>
          </div>

          <HeroRedactionDemo />
        </div>
      </section>

      <CapabilityStrip />

      {/* Workspace tools */}
      <section aria-labelledby="workspace-tools-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="workspace-tools-heading"
            className="text-[15px] font-semibold tracking-[-0.01em] text-ink"
          >
            Workspace tools
          </h2>
          <div className="flex items-center gap-1.5 text-[12px] text-ink-muted">
            <Share2 className="mr-0.5 size-3.5 text-info" aria-hidden="true" />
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
            className="group relative overflow-hidden rounded-2xl border border-primary/35 bg-panel p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-primary/60 hover:bg-panel-raised/40 md:col-span-4"
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px bg-primary/50"
            />
            <div className="flex h-full flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div className="max-w-sm">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-primary/40 bg-primary-soft text-focus-ring">
                  <ScanSearch className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.015em] text-ink">
                  Privacy Scan &amp; Redaction
                </h3>
                <p className="mt-1.5 text-[13px] leading-5 text-ink-secondary">
                  Detect emails, phone numbers, IDs, financial data and custom rules with exact
                  offsets, then replace real text locally.
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-focus-ring group-hover:text-ink">
                  Launch scanner
                  <ArrowUpRight
                    className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>

              <div
                aria-hidden="true"
                className="w-full max-w-[230px] shrink-0 space-y-2 rounded-xl border border-line bg-sidebar-bg p-3 font-mono text-[11.5px]"
              >
                <div className="flex items-center justify-between rounded-md border border-primary/35 bg-primary-soft/80 px-2.5 py-1.5 text-focus-ring">
                  <span>EMAIL</span>
                  <span className="text-ink-muted">→ [REDACTED]</span>
                </div>
                <div className="flex items-center justify-between rounded-md border border-success/35 bg-success-soft/80 px-2.5 py-1.5 text-success">
                  <span>PHONE</span>
                  <span className="text-ink-muted">→ [REDACTED]</span>
                </div>
                <div className="flex items-center justify-between rounded-md border border-warning/35 bg-warning-soft/80 px-2.5 py-1.5 text-warning">
                  <span>PAN</span>
                  <span className="text-ink-muted">→ [REDACTED]</span>
                </div>
              </div>
            </div>
          </Link>

          {/* Vault & sharing: spans both rows on desktop */}
          <Link
            href="/vault"
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-success/50 hover:bg-panel-raised/30 md:col-span-2 md:row-span-2"
          >
            <div>
              <div className="flex items-start justify-between">
                <span className="inline-flex size-10 items-center justify-center rounded-xl border border-warning/35 bg-warning-soft text-warning">
                  <LockKeyhole className="size-5" aria-hidden="true" />
                </span>
                <ArrowUpRight
                  className="size-4 text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                  aria-hidden="true"
                />
              </div>
              <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] text-ink">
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
              <span className="font-medium text-ink-secondary group-hover:text-ink">
                Open vault
              </span>
            </div>
          </Link>

          {/* Documents */}
          <Link
            href="/documents"
            className="group relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-primary/45 hover:bg-panel-raised/30 md:col-span-2"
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
            <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.015em] text-ink">
              Documents &amp; Folders
            </h3>
            <p className="mt-1 text-[12.5px] leading-5 text-ink-secondary">
              Organize TXT and Markdown notes locally with autosave, Markdown preview and version
              history.
            </p>
            <span className="mt-3 inline-flex text-[12px] font-medium text-focus-ring group-hover:text-ink">
              Open library
            </span>
          </Link>

          {/* OCR */}
          <Link
            href="/scan-and-digitize"
            className="group relative overflow-hidden rounded-2xl border border-line bg-panel p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-info/45 hover:bg-panel-raised/30 md:col-span-2"
          >
            <div className="flex items-start justify-between">
              <div
                className="relative h-11 w-14 overflow-hidden rounded-lg border border-info/35 bg-sidebar-bg p-1.5"
                aria-hidden="true"
              >
                <div className="space-y-1 opacity-75">
                  <div className="h-1 w-8 rounded-full bg-info/60" />
                  <div className="h-1 w-10 rounded-full bg-line" />
                  <div className="h-1 w-6 rounded-full bg-line" />
                  <div className="h-1 w-9 rounded-full bg-line" />
                </div>
                <div className="absolute inset-x-1.5 top-1/2 h-px bg-info/80" />
              </div>
              <ArrowUpRight
                className="size-4 text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                aria-hidden="true"
              />
            </div>
            <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.015em] text-ink">
              Scan &amp; Digitize
            </h3>
            <p className="mt-1 text-[12.5px] leading-5 text-ink-secondary">
              Extract editable text from PNG, JPEG, WEBP and PDF files directly in the browser.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-info group-hover:text-ink">
              <ScanLine className="size-3.5" aria-hidden="true" />
              Digitize file
            </span>
          </Link>
        </div>
      </section>

      {/* Workflow steps */}
      <section aria-labelledby="how-it-works">
        <h2
          id="how-it-works"
          className="mb-3 text-[15px] font-semibold tracking-[-0.01em] text-ink"
        >
          How privacy redaction works
        </h2>
        <ol className="grid gap-3 md:grid-cols-3">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="rounded-xl border border-line bg-panel p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-[#414a57]"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-primary/35 bg-primary-soft text-[12px] font-semibold tabular-nums text-focus-ring">
                  {index + 1}
                </span>
                <h3 className="text-[13.5px] font-semibold text-ink">{step.title}</h3>
              </div>
              <p className="mt-2.5 text-[12.5px] leading-5 text-ink-secondary">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <InlineNotice tone="warning">
        Automated detection is <strong className="font-semibold text-ink">not exhaustive</strong>.
        Pattern-based scanning can miss sensitive details or flag false positives. Always review
        every finding and the final output yourself before sharing.
      </InlineNotice>
    </div>
  );
}
