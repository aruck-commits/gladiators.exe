export type FolderColor = "amber" | "blue" | "teal" | "slate" | "red";

const folderPalette: Record<FolderColor, { back: string; frontTop: string; frontBottom: string; tab: string }> = {
  amber: { back: "#a97d31", frontTop: "#e2b862", frontBottom: "#c4913b", tab: "#b88937" },
  blue: { back: "#2f64a1", frontTop: "#6ba6ea", frontBottom: "#437ec4", tab: "#3871b4" },
  teal: { back: "#237355", frontTop: "#54be94", frontBottom: "#30966e", tab: "#2a8562" },
  slate: { back: "#46515e", frontTop: "#7f8c9b", frontBottom: "#5d6876", tab: "#515d6b" },
  red: { back: "#8e4040", frontTop: "#df8181", frontBottom: "#bf5858", tab: "#a74b4b" },
};

/** Dual-tone desktop folder glyph echoing the compact file-manager reference (no purple). */
export function FolderGlyph({ color = "blue", className = "size-10" }: { color?: FolderColor; className?: string }) {
  const tone = folderPalette[color];
  return (
    <svg viewBox="0 0 48 38" fill="none" aria-hidden="true" className={className}>
      <path
        d="M2 7C2 4.79086 3.79086 3 6 3H16.2C17.3282 3 18.4041 3.47678 19.1619 4.31279L21.5 6.89205C21.8789 7.31006 22.4169 7.54844 22.981 7.54844H42C44.2091 7.54844 46 9.3393 46 11.5484V31C46 33.2091 44.2091 35 42 35H6C3.79086 35 2 33.2091 2 31V7Z"
        fill={tone.back}
      />
      <rect x="4" y="10" width="40" height="5" rx="2" fill="rgba(255,255,255,0.22)" />
      <rect x="2" y="12.5" width="44" height="22.5" rx="4" fill={tone.frontBottom} />
      <path
        d="M2 16.5C2 14.2909 3.79086 12.5 6 12.5H42C44.2091 12.5 46 14.2909 46 16.5V22.5H2V16.5Z"
        fill={tone.frontTop}
        fillOpacity="0.45"
      />
      <path d="M6 13H42" stroke="rgba(255,255,255,0.32)" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

/** Compact DPRIV geometric shield-document brand mark (cobalt primary). */
export function BrandMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={className}>
      <rect width="28" height="28" rx="7" fill="#4b8bd8" />
      <rect x="0.5" y="0.5" width="27" height="27" rx="6.5" stroke="rgba(255,255,255,0.22)" />
      <path
        d="M14 5.5L21 8.4V13.8C21 18.05 17.98 21.6 14 22.8C10.02 21.6 7 18.05 7 13.8V8.4L14 5.5Z"
        fill="#10161d"
      />
      <path
        d="M11 13.8L13.1 15.9L17.2 11.4"
        stroke="#83b7ef"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
