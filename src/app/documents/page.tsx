import type { Metadata } from "next";
import { DocumentsWorkspace } from "@/features/documents/DocumentsWorkspace";

export const metadata: Metadata = { title: "Documents — DPRIV" };

export default function DocumentsPage() {
  return <DocumentsWorkspace />;
}
