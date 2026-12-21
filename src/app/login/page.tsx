import type { Metadata } from "next";
import { LoginWorkspace } from "@/features/sharing/LoginWorkspace";

export const metadata: Metadata = { title: "Sign in — DPRIV" };

export default function LoginPage() { return <LoginWorkspace />; }
