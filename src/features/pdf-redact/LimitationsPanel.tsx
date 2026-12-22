const LIMITATIONS: readonly string[] = [
  "Pages where you redact text are flattened to images — text stops being selectable there. Pages with only image redactions keep their text layer.",
  "Image redaction edits the picture inside the PDF: the selected area is painted solid black in place. If an image cannot be edited precisely (unusual encoding), the whole image object is blacked out; if that also fails, that page is flattened.",
  "Redacted pixels are permanently removed from the output. This cannot be undone.",
  "Region detection is heuristic — always review every page before exporting. The same image reused on other pages is redacted everywhere it appears.",
  "Very large or encrypted PDFs may fail. Errors are surfaced, not swallowed.",
];

/** Mandatory honest-limitations section for the PDF image redaction page. */
export function LimitationsPanel() {
  return (
    <section
      aria-label="Known limitations"
      className="rounded-xl border border-warning/35 bg-warning-soft/70 px-4 py-3.5"
    >
      <h2 className="text-[13.5px] font-semibold text-warning">Known limitations</h2>
      <ul className="mt-2 space-y-1.5">
        {LIMITATIONS.map((limitation) => (
          <li key={limitation} className="flex gap-2 text-[12.5px] leading-5 text-ink-secondary">
            <span aria-hidden="true" className="mt-[7px] size-1 shrink-0 rounded-full bg-warning" />
            <span>{limitation}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
