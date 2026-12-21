import type { Metadata } from "next";
import { ScanDigitizeWorkspace } from "@/features/ocr/ScanDigitizeWorkspace";

export const metadata: Metadata = { title: "Scan & Digitize — DPRIV" };

export default function ScanAndDigitizePage() {
  return <ScanDigitizeWorkspace />;
}
