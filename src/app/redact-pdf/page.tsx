import type { Metadata } from "next";
import { PdfRedactWorkspace } from "@/features/pdf-redact/PdfRedactWorkspace";

export const metadata: Metadata = {
  title: "PDF Image Redaction — DPRIV",
};

export default function RedactPdfPage() {
  return <PdfRedactWorkspace />;
}
