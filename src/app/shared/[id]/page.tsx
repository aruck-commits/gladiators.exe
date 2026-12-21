import type { Metadata } from "next";
import { SharedViewer } from "@/features/sharing/SharedViewer";

export const metadata: Metadata = { title: "Shared document — DPRIV" };

export default async function SharedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SharedViewer shareId={id} />;
}
