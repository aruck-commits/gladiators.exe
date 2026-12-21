"use client";

import { useEffect, useState } from "react";
import { Activity, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { loadActivity } from "@/lib/sharing/client";
import type { ShareEvent } from "@/lib/sharing/types";

export function ActivityWorkspace({ shareId }: { shareId: string }) {
  const [events, setEvents] = useState<ShareEvent[]>([]); const [error, setError] = useState<string | null>(null);
  useEffect(() => { void loadActivity(shareId).then((value) => setEvents(value.events)).catch((nextError: Error) => setError(nextError.message)); }, [shareId]);
  return <div className="mx-auto max-w-4xl"><Link href="/sharing" className="inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-ink"><ArrowLeft className="size-4" aria-hidden="true" />Shared by me</Link><header className="mt-4 border-b border-line pb-5"><p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">Sharing</p><h1 className="mt-1 text-[24px] font-semibold text-ink">Access history</h1><p className="mt-1 text-sm text-ink-secondary">Minimal event metadata only. Document contents and keys are never recorded.</p></header>{error && <div className="mt-5"><InlineNotice tone="danger" role="alert">{error}</InlineNotice></div>}{!error && <section className="mt-5 rounded-md border border-line bg-panel"><div className="divide-y divide-line">{events.length === 0 ? <p className="px-4 py-8 text-center text-sm text-ink-secondary">No access events yet.</p> : events.map((event) => <div key={event.id} className="flex items-center gap-3 px-4 py-3"><Activity className="size-4 text-primary" aria-hidden="true" /><div><p className="text-sm text-ink">{event.eventType.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-ink-muted">{event.actorLabel ?? "Anonymous secret-link access"} · {new Date(event.createdAt).toLocaleString()}</p></div></div>)}</div></section>}</div>;
}
