import { Check, ChevronsLeftRight, Paperclip } from "lucide-react";

const docBody = "text-[11.5px] leading-[1.75] text-ink-secondary sm:text-[12.5px]";
const markClass = "rounded-[3px] bg-[#f7d58a] px-1 py-px font-medium text-ink";

function RedactionBar({ width }: { width: string }) {
  return (
    <span
      className={`mx-0.5 inline-block h-[0.82em] translate-y-[0.08em] rounded-[2px] bg-ink align-baseline ${width}`}
    />
  );
}

/**
 * Before/after preview for the editorial hero: one synthetic agreement shown
 * highlighted (original) and redacted (real replacement, not an overlay).
 * Purely illustrative — every name, number and PAN below is synthetic.
 */
export function HeroRedactionDemo() {
  return (
    <figure className="relative mx-auto w-full max-w-[960px]">
      <figcaption className="sr-only">
        Synthetic preview: an employment agreement with highlighted personal details on the
        original page, and the same agreement with those values replaced by solid redaction
        bars on the redacted page.
      </figcaption>

      <div className="relative grid gap-5 sm:grid-cols-2 sm:gap-0">
        {/* Original sheet */}
        <div
          aria-hidden="true"
          className="relative rounded-[12px] border border-[#e3d3b5] bg-[#fffaf0] px-5 pb-9 pt-10 shadow-[0_20px_45px_-24px_rgba(52,36,12,0.5)] sm:-rotate-[1.4deg] sm:px-7 sm:pb-10 sm:pt-12"
        >
          {/* Binder clip */}
          <span className="absolute -top-4 left-7 inline-flex items-center sm:left-10">
            <Paperclip className="size-8 -rotate-12 text-accent drop-shadow-[0_2px_2px_rgba(52,36,12,0.25)]" strokeWidth={2.4} />
          </span>

          <span className="inline-flex items-center rounded-md border border-[#e6d6b8] bg-[#f4e8d2] px-2.5 py-1 text-[11px] font-semibold tracking-[0.01em] text-ink-secondary">
            Original
          </span>

          <h3 className="mt-3 font-display text-[21px] font-semibold leading-tight text-ink sm:text-[24px]">
            Employment Agreement
          </h3>

          <p className={`mt-2.5 ${docBody}`}>
            This Employment Agreement is made on 14 March 2026 between Techfield Solutions Pvt.
            Ltd. and <mark className={markClass}>Arudra Gamidi</mark>, residing at{" "}
            <mark className={markClass}>502, Palm Residency, Navi Mumbai</mark>,{" "}
            <mark className={markClass}>Maharashtra – 400705</mark>.
          </p>
          <p className={`mt-2.5 ${docBody}`}>
            PAN: <mark className={markClass}>BQXPG4219M</mark>
          </p>
          <p className={`mt-2.5 ${docBody}`}>
            The employee will be paid a gross salary of{" "}
            <mark className={markClass}>₹9,60,000</mark> (Nine Lakh Sixty Thousand only) per
            annum.
          </p>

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

        {/* Redacted sheet */}
        <div
          aria-hidden="true"
          className="relative rounded-[12px] border border-[#e3d3b5] bg-[#fffaf0] px-5 pb-9 pt-10 shadow-[0_24px_50px_-24px_rgba(52,36,12,0.55)] sm:-ml-5 sm:translate-y-4 sm:rotate-[1.3deg] sm:px-7 sm:pb-10 sm:pt-12"
        >
          <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-white shadow-[0_6px_16px_-8px_rgba(28,63,148,0.8)]">
            <Check className="size-3.5" strokeWidth={2.6} />
            Redacted
          </span>

          <h3 className="mt-3 font-display text-[21px] font-semibold leading-tight text-ink sm:text-[24px]">
            Employment Agreement
          </h3>

          <p className={`mt-2.5 ${docBody}`}>
            This Employment Agreement is made on 14 March 2026 between Techfield Solutions Pvt.
            Ltd. and <RedactionBar width="w-24 sm:w-28" />, residing at{" "}
            <RedactionBar width="w-32 sm:w-40" /> <RedactionBar width="w-20 sm:w-24" />{" "}
            <RedactionBar width="w-16 sm:w-20" />.
          </p>
          <p className={`mt-2.5 ${docBody}`}>
            PAN: <RedactionBar width="w-24 sm:w-28" />
          </p>
          <p className={`mt-2.5 ${docBody}`}>
            The employee will be paid a gross salary of{" "}
            <RedactionBar width="w-20 sm:w-24" /> (Nine Lakh Sixty Thousand only) per annum.
          </p>

          <p className="mt-5 inline-flex items-center gap-1.5 text-[10.5px] font-medium text-ink-muted">
            <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-ink" />
            Real characters were replaced, not covered
          </p>
        </div>

        {/* Center connector */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-panel text-ink shadow-[0_10px_24px_-10px_rgba(52,36,12,0.45)] sm:inline-flex"
        >
          <ChevronsLeftRight className="size-4.5" />
        </span>
      </div>

      <p className="mt-7 text-center text-[11.5px] text-ink-muted sm:mt-10">
        Synthetic sample · highlights show detected values; redaction replaces the real text in
        your browser.
      </p>
    </figure>
  );
}
