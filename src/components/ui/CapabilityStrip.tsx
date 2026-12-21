import {
  FileKey2,
  Fingerprint,
  KeyRound,
  Landmark,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";

const detectionCoverage = [
  { label: "Email addresses", icon: Mail, tone: "text-focus-ring" },
  { label: "Phone numbers", icon: Phone, tone: "text-success" },
  { label: "Names & addresses", icon: User, tone: "text-warning" },
  { label: "PAN & Aadhaar", icon: Fingerprint, tone: "text-danger" },
  { label: "Bank & IFSC", icon: Landmark, tone: "text-warning" },
  { label: "API keys & JWTs", icon: KeyRound, tone: "text-danger" },
  { label: "Custom phrases", icon: FileKey2, tone: "text-info" },
] as const;

/**
 * Static capability rail. Every chip stays visible and keyboard-scrollable
 * with the page instead of auto-scrolling or clipping at the container edges.
 */
export function CapabilityStrip() {
  return (
    <section
      aria-label="Supported local privacy capabilities"
      className="dpriv-card-shadow rounded-2xl border border-line bg-panel/75 px-4 py-3.5"
    >
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
        <div className="flex shrink-0 items-center gap-2 text-[11.5px] font-medium text-ink-muted">
          <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
          Scans locally for
        </div>
        <ul className="flex flex-1 flex-wrap gap-1.5">
          {detectionCoverage.map((item) => {
            const Icon = item.icon;
            return (
              <li
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-1.5 text-[11.5px] font-medium text-ink-secondary"
              >
                <Icon className={`size-3.5 ${item.tone}`} aria-hidden="true" />
                {item.label}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
