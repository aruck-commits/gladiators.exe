import type { Metadata } from "next";
import { SharedWithMeWorkspace } from "@/features/sharing/SharingLists";
export const metadata: Metadata = { title: "Shared with me — DPRIV" };
export default function SharedWithMePage() { return <SharedWithMeWorkspace />; }
