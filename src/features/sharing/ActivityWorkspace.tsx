"use client";

import { useEffect, useState } from "react";
import { Activity, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadActivity } from "@/lib/sharing/client";
import type { ShareEvent } from "@/lib/sharing/types";

export function ActivityWorkspace({ shareId }: { shareId: string }) {
  const [events, setEvents] = useState<ShareEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadActivity(shareId)
      .then((value) => setEvents(value.events))
      .catch((nextError: Error) => setError(nextError.message));
  }, [shareId]);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link
        href="/sharing"
        className="inline-flex items-center gap-1.5 text-[13px] text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Shared by me
      </Link>

      <PageHeader
        eyebrow="Sharing"
        title="Access history"
        description="Minimal event metadata only. Document contents and keys are never recorded."
      />

      {error && (
        <InlineNotice tone="danger" role="alert">
          {error}
        </InlineNotice>
      )}

      {!error && (
        <section className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="divide-y divide-line-subtle">
            {events.length === 0 ? (
              <p className="px-4 py-10 text-center text-[13px] text-ink-secondary">
                No access events yet.
              </p>
            ) : (
              events.map((event) => (
                <div key={event.id} className="flex items-center gap-3 px-4 py-3 hover:bg-panel-hover/60">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary-soft text-focus-ring">
                    <Activity className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium capitalize text-ink">
                      {event.eventType.replaceAll("_", " ")}
                    </p>
                    <p className="mt-0.5 text-[12px] tabular-nums text-ink-muted">
                      {event.actorLabel ?? "Anonymous secret-link access"} ·{" "}
                      {new Date(event.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
