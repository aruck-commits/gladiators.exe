import type { Metadata } from "next";
import { SharedByMeWorkspace } from "@/features/sharing/SharingLists";
export const metadata: Metadata = { title: "Shared by me — DPRIV" };
export default function SharingPage() { return <SharedByMeWorkspace />; }
