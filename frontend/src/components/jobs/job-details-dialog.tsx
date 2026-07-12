"use client";

import { BadgeCheck, Building2, CircleDollarSign, Code2, ExternalLink, FileText, Laptop, MapPin, Sparkles } from "lucide-react";

import { EmailSyncPanel } from "@/components/jobs/email-sync-panel";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { downloadInterviewPrep } from "@/lib/interview-prep";
import { formatDate } from "@/lib/status-config";
import type { Job } from "@/types/job";

interface JobDetailsDialogProps {
  job: Job | null;
  isOpen: boolean;
  isSaving?: boolean;
  onOpenChange: (open: boolean) => void;
  onSaveEmailRule: (jobId: string, rule: string) => Promise<Job>;
}

function DetailItem({ icon: Icon, label, value }: { icon: typeof MapPin; label: string; value?: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </div>
      <div className="mt-1 text-sm font-medium">{value || "-"}</div>
    </div>
  );
}

export function JobDetailsDialog({ job, isOpen, isSaving, onOpenChange, onSaveEmailRule }: JobDetailsDialogProps) {
  if (!job) return null;
  const tech = Array.isArray(job.primary_tech_stack) ? job.primary_tech_stack.filter(Boolean) : [];
  const isInterviewing = String(job.status || "").toLowerCase() === "interviewing";
  const hasInterviewPrep = Boolean(job.interview_prep_json);
  const isGeneratingPrep = isInterviewing && !hasInterviewPrep && Boolean(isSaving);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="grid max-h-[92vh] grid-rows-[auto_1fr]">
          <div className="border-b p-5 pr-12">
            <DialogHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <DialogTitle className="line-clamp-2 text-xl">{job.title || "Untitled job"} </DialogTitle>
                  <DialogDescription className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {job.company_name || "Unknown company"}
                    </span>
                    {job.location ? (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {job.location}
                      </span>
                    ) : null}
                  </DialogDescription>
                </div>
                <StatusBadge status={job.status} />
              </div>
            </DialogHeader>
          </div>
          <ScrollArea className="min-h-0">
            <div className="grid gap-5 p-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem icon={Laptop} label="Work arrangement" value={job.work_arrangement_note ? `${job.work_arrangement} - ${job.work_arrangement_note}` : job.work_arrangement} />
                <DetailItem icon={CircleDollarSign} label="Salary" value={job.salary_metadata} />
                <DetailItem icon={BadgeCheck} label="Experience" value={job.experience_required_years !== null && job.experience_required_years !== undefined ? `${job.experience_required_years}+ years` : undefined} />
                <DetailItem icon={Code2} label="Source" value={job.source_platform} />
                <DetailItem icon={MapPin} label="Saved" value={formatDate(job.created_at)} />
                <DetailItem
                  icon={ExternalLink}
                  label="Original posting"
                  value={
                    job.source_url ? (
                      <Button variant="link" asChild className="h-auto p-0 text-sm">
                        <a href={job.source_url} target="_blank" rel="noreferrer">
                          Open source
                        </a>
                      </Button>
                    ) : undefined
                  }
                />
              </div>

              {tech.length ? (
                <section className="grid gap-2">
                  <h3 className="text-sm font-semibold">Tech stack</h3>
                  <div className="flex flex-wrap gap-2">
                    {tech.map((item) => (
                      <Badge key={item} variant="secondary" className="rounded-md">
                        {item}
                      </Badge>
                    ))}
                  </div>
                </section>
              ) : null}

              <Separator />

              {isInterviewing && (hasInterviewPrep || isGeneratingPrep) ? (
                <section className="grid gap-3 rounded-lg border border-primary/25 bg-primary/5 p-4">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      Mock interview prep
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">Generated from the saved role title and job description.</p>
                  </div>
                  {hasInterviewPrep ? (
                    <Button className="w-full sm:w-fit" onClick={() => downloadInterviewPrep(job)}>
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      Download Mock Interview Prep
                    </Button>
                  ) : (
                    <Button className="w-full sm:w-fit" disabled>
                      <Sparkles className="h-4 w-4 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
                      Generating Prep Guide...
                    </Button>
                  )}
                </section>
              ) : null}

              <section className="grid gap-3">
                <h3 className="text-sm font-semibold">Job description</h3>
                <div className="max-w-3xl whitespace-pre-wrap rounded-lg border bg-card p-4 text-sm leading-7 text-card-foreground">
                  {job.description || "No description preview."}
                </div>
              </section>

              <EmailSyncPanel job={job} isSaving={isSaving} onSave={onSaveEmailRule} />
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}
