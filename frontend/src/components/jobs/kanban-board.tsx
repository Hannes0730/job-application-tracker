"use client";

import { KanbanLane } from "@/components/jobs/kanban-lane";
import { LANE_ORDER, laneForStatus } from "@/lib/status-config";
import type { Job } from "@/types/job";

interface KanbanBoardProps {
  jobs: Job[];
  pendingJobIds: Set<string>;
  onStatusChange: (jobId: string, status: string) => void;
  onViewDetails: (job: Job) => void;
  onDelete: (job: Job) => void;
}

export function KanbanBoard({ jobs, pendingJobIds, onStatusChange, onViewDetails, onDelete }: KanbanBoardProps) {
  return (
    <div className="overflow-x-auto pb-3" aria-live="polite">
      <div className="flex min-w-max gap-4">
        {LANE_ORDER.map((lane) => (
          <KanbanLane
            key={lane}
            lane={lane}
            jobs={jobs.filter((job) => laneForStatus(job.status) === lane)}
            pendingJobIds={pendingJobIds}
            onStatusChange={onStatusChange}
            onViewDetails={onViewDetails}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}
