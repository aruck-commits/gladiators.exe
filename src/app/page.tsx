import Link from "next/link";
import { ArrowRight, FileText, ScanSearch, ShieldCheck } from "lucide-react";
import { InlineNotice } from "@/components/ui/InlineNotice";

const steps = [
  {
    title: "Paste your text",
    body: "Drop document text into the Privacy Scan workspace. It never leaves this browser tab.",
  },
  {
    title: "Review highlighted findings",
    body: "The local engine flags email addresses and phone numbers with exact positions and counts.",
  },
  {
    title: "Choose what to hide",
    body: "Select individual findings, redact them into [REDACTED], then copy or download the result.",
  },
];

const p0Included = [
  "Email and phone detection",
  "Per-occurrence selection",
  "[REDACTED] replacement",
  "Copy and .txt download",
];

const p0Planned = [
  "Document library and folders",
  "OCR and digitization",
  "Encrypted vault",
  "Sharing and collaboration",
];

export default function OverviewPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <section className="border-b border-line pb-6">
        <p className="text-sm font-medium text-primary">DPRIV workspace</p>
        <h1 className="mt-1 text-[24px] font-semibold leading-8 text-ink">
          Your documents, your privacy
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-ink-secondary">
          DPRIV prepares documents for safe sharing. Create and edit local TXT
          or Markdown documents, then scan pasted text for email addresses and
          phone numbers — processed entirely on your device.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link
            href="/documents"
            className="inline-flex items-center justify-center gap-2 rounded-md border border-transparent bg-primary px-4 py-2.5 text-sm font-semibold text-[#12171c] transition-colors hover:bg-primary-hover"
          >
            <FileText className="size-4" aria-hidden="true" />
            Open documents
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link href="/privacy-scan" className="inline-flex items-center justify-center gap-2 rounded-md border border-line bg-panel-raised px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-panel-hover">
            <ScanSearch className="size-4" aria-hidden="true" />
            New privacy scan
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
            Runs locally — no server receives your text
          </span>
        </div>
      </section>

      <section className="py-6" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="text-[17px] font-semibold text-ink">
          How the P0 privacy scan works
        </h2>
        <ol className="mt-3 grid gap-3 md:grid-cols-3">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="rounded-md border border-line bg-panel p-4"
            >
              <span className="flex size-6 items-center justify-center rounded-full border border-line bg-panel-raised text-xs font-semibold text-ink-secondary">
                {index + 1}
              </span>
              <h3 className="mt-2 text-sm font-semibold text-ink">
                {step.title}
              </h3>
              <p className="mt-1 text-[13px] leading-5 text-ink-secondary">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 md:grid-cols-2" aria-label="Available scope">
        <div className="rounded-md border border-line bg-panel p-4">
          <h2 className="text-sm font-semibold text-ink">Available now</h2>
          <ul className="mt-2 space-y-1.5 text-[13px] text-ink-secondary">
            <li className="flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rounded-full bg-success" />Local document library and folders</li>
            <li className="flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rounded-full bg-success" />TXT and Markdown editing</li>
            {p0Included.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-success"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-md border border-line bg-panel p-4">
          <h2 className="text-sm font-semibold text-ink">Planned later</h2>
          <ul className="mt-2 space-y-1.5 text-[13px] text-ink-muted">
            {p0Planned.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-ink-muted"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="mt-6">
        <InlineNotice tone="warning">
          Detection is <strong className="font-semibold text-ink">not
          exhaustive</strong>. The scan covers email addresses and phone numbers
          only, and it can miss or misclassify text. Always review the findings
          and the final output yourself before sharing anything.
        </InlineNotice>
      </div>
    </div>
  );
}
