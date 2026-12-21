"use client";

import { useEffect, useState } from "react";
import { Check, Paperclip } from "lucide-react";

const docBody = "text-[11.5px] leading-[1.75] text-ink-secondary sm:text-[12.5px]";
const markClass = "rounded-[3px] bg-warning/30 px-1 py-px font-medium text-ink";
const TOTAL_VALUES = 5;
const STEP_MS = 700;
const HOLD_STEPS = 4;

/** Chip shown in place of a redacted value, matching the real engine output. */
function RedactedChip() {
  return (
    <span
      className="dpriv-rise mx-0.5 inline-flex translate-y-[0.08em] items-center rounded-[3px] bg-ink px-1.5 py-px align-baseline text-[10px] font-bold uppercase leading-[1.5] tracking-[0.06em] text-app-bg"
    >
      REDACTED
    </span>
  );
}

interface AgreementBodyProps {
  /** Number of values already redacted in this render (0–5). */
  redactedCount: number;
}

function AgreementBody({ redactedCount }: AgreementBodyProps) {
  const value = (index: number, original: string) =>
    index < redactedCount ? <RedactedChip /> : <mark className={markClass}>{original}</mark>;

  return (
    <>
      <p className={`mt-2.5 ${docBody}`}>
        This Employment Agreement is made on 14 March 2026 between Techfield Solutions Pvt.
        Ltd. and {value(0, "Arudra Gamidi")}, residing at {value(1, "502, Palm Residency, Navi Mumbai")},{" "}
        {value(2, "Maharashtra – 400705")}.
      </p>
      <p className={`mt-2.5 ${docBody}`}>
        PAN: {value(3, "BQXPG4219M")}
      </p>
      <p className={`mt-2.5 ${docBody}`}>
        The employee will be paid a gross salary of {value(4, "₹9,60,000")} (Nine Lakh Sixty
        Thousand only) per annum.
      </p>
    </>
  );
}

/**
 * Live redaction demo: the highlighted sample document is redacted value by
 * value in real time — the same replacement the Privacy Scan performs — then
 * resets and loops. Static (fully redacted) under reduced motion.
 * Purely illustrative — every name, number and PAN below is synthetic.
 */
export function HeroRedactionDemo() {
  const [redactedCount, setRedactedCount] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq?.matches) {
      // Static, fully redacted preview when the user prefers no motion.
      const raf = window.requestAnimationFrame(() => setRedactedCount(TOTAL_VALUES));
      return () => window.cancelAnimationFrame(raf);
    }
    let tick = 0;
    const timer = window.setInterval(() => {
      tick += 1;
      setRedactedCount((current) => {
        if (current < TOTAL_VALUES) return current + 1;
        // Hold the completed state for a few steps, then replay.
        return tick % (TOTAL_VALUES + HOLD_STEPS) === 0 ? 0 : TOTAL_VALUES;
      });
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, []);

  const done = redactedCount >= TOTAL_VALUES;

  return (
    <figure className="relative mx-auto w-full max-w-[960px]">
      <figcaption className="sr-only">
        Synthetic preview: an employment agreement whose detected personal details are
        progressively replaced by solid redaction chips — the same real replacement the
        Privacy Scan performs in your browser.
      </figcaption>

      <div className="relative grid gap-5 sm:grid-cols-2 sm:gap-0">
        {/* Original sheet */}
        <div
          aria-hidden="true"
          className="relative rounded-[12px] border border-line bg-panel-raised px-5 pb-9 pt-10 shadow-[0_20px_45px_-24px_rgba(0,0,0,0.6)] sm:-rotate-[1.4deg] sm:px-7 sm:pb-10 sm:pt-12"
        >
          {/* Binder clip */}
          <span className="absolute -top-4 left-7 inline-flex items-center sm:left-10">
            <Paperclip className="size-8 -rotate-12 text-accent drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]" strokeWidth={2.4} />
          </span>

          <span className="inline-flex items-center rounded-md border border-line-subtle bg-panel px-2.5 py-1 text-[11px] font-semibold tracking-[0.01em] text-ink-secondary">
            Original
          </span>

          <h3 className="mt-3 font-display text-[21px] font-semibold leading-tight text-ink sm:text-[24px]">
            Employment Agreement
          </h3>

          <AgreementBody redactedCount={0} />

          {/* Stylised signature */}
          <svg
            viewBox="0 0 120 34"
            className="mt-5 h-7 w-28 text-ink-secondary/75"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <path d="M4 24c8-14 14-18 16-10s-6 16 2 12 10-16 14-10 2 12 10 4 10-12 14-6 6 10 12 2 10-10 18-6 14 6 22 2" />
          </svg>
        </div>

        {/* Redacting sheet — the transition happens here */}
        <div
          aria-hidden="true"
          className="relative rounded-[12px] border border-line bg-panel-raised px-5 pb-9 pt-10 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.65)] sm:-ml-5 sm:translate-y-4 sm:rotate-[1.3deg] sm:px-7 sm:pb-10 sm:pt-12"
        >
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold text-white shadow-[0_6px_16px_-8px_rgba(23,23,245,0.6)] transition-opacity ${
              done ? "bg-primary" : "bg-primary/70"
            }`}
          >
            {done ? (
              <>
                <Check className="size-3.5" strokeWidth={2.6} />
                Redacted
              </>
            ) : (
              <>Redacting {redactedCount}/{TOTAL_VALUES}</>
            )}
          </span>

          <h3 className="mt-3 font-display text-[21px] font-semibold leading-tight text-ink sm:text-[24px]">
            Employment Agreement
          </h3>

          <AgreementBody redactedCount={redactedCount} />

          <p className="mt-5 inline-flex items-center gap-1.5 text-[10.5px] font-medium text-ink-muted">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-ink" />
            Real characters were replaced, not covered
          </p>
        </div>
      </div>

      <p className="mt-7 text-center text-[11.5px] text-ink-muted sm:mt-10">
        Synthetic sample · watch detected values get redacted live; redaction replaces the real
        text in your browser.
      </p>
    </figure>
  );
}
