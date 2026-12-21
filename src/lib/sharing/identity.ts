/**
 * Minimal recipient identity masking used for watermarks and activity labels.
 * Pure function — never logs or transmits the original address.
 */
export function maskedEmail(email: string | null): string {
  if (!email) return "Verified recipient";
  const [local, domain] = email.split("@", 2);
  if (!domain || local.length < 2) return email;
  return `${local[0]}${"•".repeat(Math.min(3, Math.max(1, local.length - 1)))}@${domain}`;
}
