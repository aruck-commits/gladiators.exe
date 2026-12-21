import { KeyRound, LockKeyhole, Share2 } from "lucide-react";

const protections = [
  {
    title: "AES-256-GCM",
    detail: "Every document encrypted at rest",
    icon: LockKeyhole,
    tone: "border-warning/35 bg-warning-soft text-warning",
  },
  {
    title: "PBKDF2 · 600k",
    detail: "Password-wrapped vault key",
    icon: KeyRound,
    tone: "border-primary/35 bg-primary-soft text-focus-ring",
  },
  {
    title: "Fragment-key links",
    detail: "Share keys never reach the server",
    icon: Share2,
    tone: "border-success/35 bg-success-soft text-success",
  },
] as const;

/** Compact static summary of the vault and sharing protections. */
export function VaultProtectionStack() {
  return (
    <ul className="space-y-2" aria-label="Local vault protections">
      {protections.map((protection) => {
        const Icon = protection.icon;
        return (
          <li
            key={protection.title}
            className="flex items-center gap-2.5 rounded-xl border border-line-subtle bg-sidebar-bg/70 px-3 py-2.5"
          >
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${protection.tone}`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-medium leading-4 text-ink">
                {protection.title}
              </span>
              <span className="mt-0.5 block text-[10.5px] leading-4 text-ink-muted">
                {protection.detail}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
