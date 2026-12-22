"use client";

import Image from "next/image";
import {
  DPRIV_APP_NAME,
  DPRIV_APP_TAGLINE,
  DPRIV_APP_VERSION,
} from "@/lib/settings/settings-defaults";
import { SettingsInfoRow, SettingsSection } from "../components";

const FEATURES: ReadonlyArray<{ milestone: string; summary: string }> = [
  { milestone: "P0", summary: "Local text redaction — pure TypeScript PII detection and true text replacement in the browser." },
  { milestone: "P1-A", summary: "Document management core — folders, versions, trash, TXT/Markdown import and export." },
  { milestone: "P1-B", summary: "Scan & Digitize — browser-side OCR of scans and PDFs; the PP-OCRv5 model downloads on first use." },
  { milestone: "P1-C", summary: "Privacy intelligence — extended detectors, instruction-policy protection and redaction workflow UX." },
  { milestone: "P1-D", summary: "Encrypted vault — AES-256-GCM documents with PBKDF2 (600,000 iterations) password and recovery wrappers." },
  { milestone: "P1-E", summary: "Secure sharing — encrypted snapshot shares with secret links, optional passwords and access activity." },
];

const STACK = [
  "Next.js (App Router)",
  "React 19",
  "TypeScript (strict)",
  "Tailwind CSS v4",
  "Web Crypto (AES-256-GCM, PBKDF2)",
  "IndexedDB",
  "PaddleOCR browser build",
  "Supabase (optional sharing backend)",
  "Vitest",
];

/**
 * Honest about page. The version comes from the build-time constant in
 * src/lib/settings/settings-defaults.ts, which a unit test keeps in sync with
 * package.json (importing package.json into client bundles is brittle).
 */
export function AboutSection() {
  return (
    <SettingsSection id="about" title="About DPRIV" description="What this workspace is, what it ships, and what it cannot do.">
      <div className="flex items-center gap-3 px-4 py-3">
        <Image src="/logo-64.png" alt="DPRIV logo" width={44} height={44} className="rounded-lg" />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-ink">{DPRIV_APP_NAME}</p>
          <p className="text-[12px] text-ink-muted break-words">{DPRIV_APP_TAGLINE}</p>
          <p className="mt-0.5 text-[12px] text-ink-muted break-words">
            Version {DPRIV_APP_VERSION} · runs locally in your browser
          </p>
        </div>
      </div>
      <SettingsInfoRow
        label="Description"
        value="DPRIV is a privacy-first document workspace: scan, redact, store encrypted and share documents on your own terms. Text processing happens locally in the browser; only explicitly shared, encrypted snapshots leave the device."
      />
      <div className="px-4 py-3">
        <p className="text-[13px] font-medium text-ink">Shipped features</p>
        <ul className="mt-2 space-y-1.5 text-[12.5px] leading-5 text-ink-secondary">
          {FEATURES.map((feature) => (
            <li key={feature.milestone} className="flex gap-2">
              <span className="shrink-0 rounded border border-line-subtle bg-sidebar-bg px-1.5 py-0.5 text-[10.5px] font-semibold leading-4 text-ink-muted">
                {feature.milestone}
              </span>
              <span className="min-w-0 break-words">{feature.summary}</span>
            </li>
          ))}
        </ul>
      </div>
      <SettingsInfoRow label="Tech stack" value={STACK.join(" · ")} />
      <div className="px-4 py-3">
        <p className="text-[13px] font-medium text-ink">Honest limitations</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[12.5px] leading-5 text-ink-secondary">
          <li>PII detection is heuristic and not exhaustive — always review findings and the final document.</li>
          <li>No security audit has been performed; DPRIV makes no security or legal-compliance guarantees.</li>
          <li>Recipients of a share can screenshot, photograph or copy content; nothing remote can prevent or erase that.</li>
          <li>Browser zeroization of unlocked keys cannot be fully guaranteed; a local vault is not a backup.</li>
          <li>Secure sharing needs a configured Supabase backend; without it DPRIV is a local-only workspace.</li>
        </ul>
      </div>
    </SettingsSection>
  );
}
