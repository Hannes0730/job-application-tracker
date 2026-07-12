"use client";

import { ExternalLink, PanelRightOpen } from "lucide-react";

import { DeleteJobDialog } from "@/components/jobs/delete-job-dialog";
import { Button } from "@/components/ui/button";
import type { Job } from "@/types/job";

interface JobCardActionsProps {
  job: Job;
  disabled?: boolean;
  onViewDetails: () => void;
  onDelete: (job: Job) => void;
}

export function JobCardActions({ job, disabled, onViewDetails, onDelete }: JobCardActionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <Button type="button" variant="outline" size="sm" onClick={onViewDetails}>
        <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
        Details
      </Button>
      {job.source_url ? (
        <Button variant="ghost" size="sm" asChild>
          <a href={job.source_url} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Source
          </a>
        </Button>
      ) : null}
      <DeleteJobDialog job={job} disabled={disabled} onDelete={onDelete} />
    </div>
  );
}
