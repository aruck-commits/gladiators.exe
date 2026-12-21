import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsWorkspace } from "@/features/settings/SettingsWorkspace";

export const metadata: Metadata = { title: "Settings — DPRIV" };

function SettingsFallback() {
  return <div className="mx-auto h-64 max-w-6xl animate-pulse rounded-xl border border-line bg-panel" aria-label="Loading settings" />;
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsFallback />}>
      <SettingsWorkspace />
    </Suspense>
  );
}
