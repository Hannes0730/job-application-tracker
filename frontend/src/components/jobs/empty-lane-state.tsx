import type { LucideIcon } from "lucide-react";

import { PIPELINE_STATUS_CONFIG, type LaneStatus } from "@/lib/status-config";

const emptyCopy: Record<LaneStatus, { title: string; description: string }> = {
  saved: {
    title: "No saved jobs yet",
    description: "New opportunities will appear here."
  },
  applied: {
    title: "No applications yet",
    description: "Jobs move here once you apply."
  },
  interviewing: {
    title: "No interviews yet",
    description: "Jobs move here when conversations begin."
  },
  offer: {
    title: "No offers yet",
    description: "Offers will appear here when they arrive."
  },
  closed: {
    title: "Nothing closed",
    description: "Completed opportunities will appear here."
  }
};

export function EmptyLaneState({ lane }: { lane: LaneStatus }) {
  const config = PIPELINE_STATUS_CONFIG[lane];
  const copy = emptyCopy[lane];
  const Icon = config.icon as LucideIcon;

  return (
    <div className="rounded-lg border border-dashed bg-background p-4 text-center">
      <Icon className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
      <p className="mt-2 text-sm font-medium">{copy.title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{copy.description}</p>
    </div>
  );
}
