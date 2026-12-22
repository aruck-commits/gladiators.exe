"use client";

import {
  MAX_REDACTION_LABEL_LENGTH,
  getSettingsService,
} from "@/lib/settings";
import { OCR_LANGUAGES } from "@/lib/ocr/types";
import {
  SettingsInfoRow,
  SettingsSection,
  SettingsTextField,
  SettingsToggle,
} from "../components";
import { useSettings } from "../useSettings";

const availableLanguages = OCR_LANGUAGES.filter((language) => language.available);
const unavailableLanguages = OCR_LANGUAGES.filter((language) => !language.available);

/**
 * Privacy explanations and redaction preferences. There are deliberately no
 * "privacy switches" here that would not change real behaviour.
 */
export function PrivacySection() {
  const settings = useSettings();

  return (
    <SettingsSection
      id="privacy"
      title="Privacy"
      description="What DPRIV does and does not do with your data, plus redaction defaults."
    >
      <div className="grid gap-3 px-4 py-3 text-[12.5px] leading-5 text-ink-secondary lg:grid-cols-2">
        <div className="min-w-0 break-words rounded-lg border border-line-subtle bg-sidebar-bg/60 p-3">
          <p className="text-[13px] font-medium text-ink">Processed locally</p>
          <p className="mt-1">
            Document text, PII detection and redaction run in your browser with pure TypeScript and
            Web Crypto. No server, telemetry, analytics or AI provider ever receives your text.
          </p>
        </div>
        <div className="min-w-0 break-words rounded-lg border border-line-subtle bg-sidebar-bg/60 p-3">
          <p className="text-[13px] font-medium text-ink">What does leave the device</p>
          <p className="mt-1">
            Only if you share: an encrypted snapshot of one document goes to the Supabase storage
            bucket, and the optional account provider processes your email and session. Nothing
            else is uploaded.
          </p>
        </div>
        <div className="min-w-0 break-words rounded-lg border border-line-subtle bg-sidebar-bg/60 p-3">
          <p className="text-[13px] font-medium text-ink">Detection is heuristic</p>
          <p className="mt-1">
            PII detection is pattern-based and not exhaustive. Always review every finding before
            redacting, and re-read the final document — DPRIV does not claim legal compliance or
            complete anonymization.
          </p>
        </div>
        <div className="min-w-0 break-words rounded-lg border border-line-subtle bg-sidebar-bg/60 p-3">
          <p className="text-[13px] font-medium text-ink">Recipients stay in control</p>
          <p className="mt-1">
            Anyone who can view a shared document can screenshot it, photograph the screen or copy
            content. No remote feature can erase or prevent that. Watermarks help, but are not
            protection.
          </p>
        </div>
      </div>

      <SettingsTextField
        label="Default redaction label"
        description={`Replacement text pre-filled when redacting (max ${MAX_REDACTION_LABEL_LENGTH} characters). Leave empty to redact without a label.`}
        value={settings.redactionDefaultLabel}
        maxLength={MAX_REDACTION_LABEL_LENGTH}
        placeholder="e.g. [REDACTED]"
        onChange={(value) => getSettingsService().set({ redactionDefaultLabel: value })}
      />
      <SettingsToggle
        label="Confirm before redacting"
        description="Ask for confirmation before a redaction is applied to the document text."
        checked={settings.confirmBeforeRedact}
        onChange={(checked) => getSettingsService().set({ confirmBeforeRedact: checked })}
      />
      <SettingsInfoRow
        label="OCR (Scan & Digitize)"
        description="Browser-side only."
        value={`Runs entirely in your browser. The PP-OCRv5 model for ${availableLanguages
          .map((language) => language.label)
          .join(", ")} is downloaded on first use.${
          unavailableLanguages.length
            ? ` ${unavailableLanguages.map((language) => language.label).join(", ")} are not supported yet — no verified browser model is bundled.`
            : ""
        }`}
      />
    </SettingsSection>
  );
}
