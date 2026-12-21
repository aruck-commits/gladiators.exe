import type { Metadata } from "next";
import { ActivityWorkspace } from "@/features/sharing/ActivityWorkspace";
export const metadata: Metadata = { title: "Sharing activity — DPRIV" };
export default async function SharingActivityPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) { const { id } = await searchParams; return id ? <ActivityWorkspace shareId={id} /> : <ActivityWorkspace shareId="invalid" />; }
