"use client";

import { BadgeCheck, Building2, CircleDollarSign, Code2, Laptop, MapPin } from "lucide-react";

import { JobCardActions } from "@/components/jobs/job-card-actions";
import { JobStatusSelect } from "@/components/jobs/job-status-select";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/status-config";
import { cn } from "@/lib/utils";
import type { Job } from "@/types/job";

interface JobCardProps {
  job: Job;
  isPending?: boolean;
  onStatusChange: (jobId: string, status: string) => void;
  onViewDetails: (job: Job) => void;
  onDelete: (job: Job) => void;
}

function valueOrDash(value?: string | null) {
  return value || "-";
}

function MetadataItem({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </span>
  );
}

function TechBadges({ technologies }: { technologies?: string[] | null }) {
  const tech = Array.isArray(technologies) ? technologies.filter(Boolean) : [];
  if (!tech.length) return null;
  const visible = tech.slice(0, 3);
  const extraCount = tech.length - visible.length;

  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((item) => (
        <Badge key={item} variant="secondary" className="max-w-[8rem] truncate rounded-md px-1.5 py-0 text-[11px]">
          {item}
        </Badge>
      ))}
      {extraCount > 0 ? (
        <Badge variant="outline" className="rounded-md px-1.5 py-0 text-[11px]">
          +{extraCount}
        </Badge>
      ) : null}
    </div>
  );
}

export function JobCard({ job, isPending, onStatusChange, onViewDetails, onDelete }: JobCardProps) {
  return (
    <Card className={cn("group grid gap-3 p-3 shadow-[0_8px_18px_rgba(15,23,42,0.05)] transition hover:-translate-y-0.5 hover:shadow-soft motion-reduce:hover:translate-y-0", isPending && "opacity-70")}>
      <div className="grid gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="line-clamp-2 text-sm font-semibold leading-snug">{valueOrDash(job.title)}</h4>
            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{valueOrDash(job.company_name)}</span>
            </p>
          </div>
          <StatusBadge status={job.status} className="shrink-0" />
        </div>
        <JobStatusSelect status={job.status} disabled={isPending} onChange={(status) => onStatusChange(job.id, status)} />
      </div>

      <div className="grid gap-1.5">
        <MetadataItem icon={MapPin}>{valueOrDash(job.location)}</MetadataItem>
        <MetadataItem icon={Laptop}>{job.work_arrangement_note ? `${job.work_arrangement} - ${job.work_arrangement_note}` : valueOrDash(job.work_arrangement)}</MetadataItem>
        {job.salary_metadata ? <MetadataItem icon={CircleDollarSign}>{job.salary_metadata}</MetadataItem> : null}
        {job.experience_required_years !== null && job.experience_required_years !== undefined ? (
          <MetadataItem icon={BadgeCheck}>{job.experience_required_years}+ years</MetadataItem>
        ) : null}
        <MetadataItem icon={Code2}>{job.source_platform || "Unknown source"} {job.created_at ? `- saved ${formatDate(job.created_at)}` : ""}</MetadataItem>
      </div>

      <TechBadges technologies={job.primary_tech_stack} />

      <p className="line-clamp-3 text-xs leading-5 text-muted-foreground">{job.description || "No description preview."}</p>

      <JobCardActions job={job} disabled={isPending} onViewDetails={() => onViewDetails(job)} onDelete={onDelete} />
    </Card>
  );
}
