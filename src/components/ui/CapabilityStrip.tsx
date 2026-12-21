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

function Chip({ icon: Icon, label, tone, hidden }: {
  icon: typeof Mail;
  label: string;
  tone: string;
  hidden?: boolean;
}) {
  return (
    <li
      aria-hidden={hidden ? "true" : undefined}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-1.5 text-[11.5px] font-medium text-ink-secondary"
    >
      <Icon className={`size-3.5 ${tone}`} aria-hidden="true" />
      {label}
    </li>
  );
}

/**
 * Capability rail with a continuous marquee loop. The list is duplicated for
 * the seamless wrap; duplicate chips are aria-hidden. Pauses on hover and
 * collapses to a static wrapped row under reduced motion (CSS handles both).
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
        <div className="dpriv-marquee-viewport group relative min-w-0 flex-1 overflow-hidden">
          <ul className="dpriv-marquee-track flex w-max items-center gap-1.5 group-hover:[animation-play-state:paused]">
            {detectionCoverage.map((item) => (
              <Chip key={item.label} icon={item.icon} label={item.label} tone={item.tone} />
            ))}
            {detectionCoverage.map((item) => (
              <Chip key={`${item.label}-dup`} icon={item.icon} label={item.label} tone={item.tone} hidden />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
