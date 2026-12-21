import type { Metadata } from "next";
import { TrashWorkspace } from "@/features/documents/TrashWorkspace";

export const metadata: Metadata = { title: "Trash — DPRIV" };

export default function TrashPage() {
  return <TrashWorkspace />;
}
