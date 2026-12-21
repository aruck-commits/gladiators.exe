import type { Metadata } from "next";
import { DocumentEditor } from "@/features/documents/DocumentEditor";

export const metadata: Metadata = { title: "Document editor — DPRIV" };

export default async function DocumentEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentEditor documentId={id} />;
}
