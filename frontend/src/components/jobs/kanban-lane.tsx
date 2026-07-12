"use client";

import { EmptyLaneState } from "@/components/jobs/empty-lane-state";
import { JobCard } from "@/components/jobs/job-card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PIPELINE_STATUS_CONFIG, type LaneStatus } from "@/lib/status-config";
import { cn } from "@/lib/utils";
import type { Job } from "@/types/job";

interface KanbanLaneProps {
  lane: LaneStatus;
  jobs: Job[];
  pendingJobIds: Set<string>;
  onStatusChange: (jobId: string, status: string) => void;
  onViewDetails: (job: Job) => void;
  onDelete: (job: Job) => void;
}

export function KanbanLane({ lane, jobs, pendingJobIds, onStatusChange, onViewDetails, onDelete }: KanbanLaneProps) {
  const config = PIPELINE_STATUS_CONFIG[lane];
  const Icon = config.icon;

  return (
    <section className={cn("flex min-h-[32rem] w-[19rem] shrink-0 flex-col rounded-lg border bg-card", config.tintClass)} aria-label={`${config.label} jobs`}>
      <header className="flex items-center justify-between gap-3 border-b bg-card/75 px-3 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("h-2.5 w-2.5 rounded-full", config.laneAccent)} aria-hidden="true" />
          <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <h3 className="truncate text-sm font-semibold">{config.label}</h3>
        </div>
        <span className="rounded-md border bg-background px-2 py-0.5 text-xs font-semibold text-muted-foreground">{jobs.length}</span>
      </header>
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid gap-3 p-3">
          {jobs.length ? (
            jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                isPending={pendingJobIds.has(job.id)}
                onStatusChange={onStatusChange}
                onViewDetails={onViewDetails}
                onDelete={onDelete}
              />
            ))
          ) : (
            <EmptyLaneState lane={lane} />
          )}
        </div>
      </ScrollArea>
    </section>
  );
}
