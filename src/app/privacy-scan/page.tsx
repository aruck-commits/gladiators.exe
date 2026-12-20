import type { Metadata } from "next";
import { PrivacyScanWorkspace } from "@/features/privacy-scan/PrivacyScanWorkspace";

export const metadata: Metadata = {
  title: "Privacy Scan — DPRIV",
};

export default function PrivacyScanPage() {
  return <PrivacyScanWorkspace />;
}
