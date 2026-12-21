import type { Metadata } from "next";
import { VaultWorkspace } from "@/features/vault/VaultWorkspace";

export const metadata: Metadata = { title: "Vault — DPRIV" };

export default function VaultPage() {
  return <VaultWorkspace />;
}
