"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Building2, CircleDollarSign, Code2, ExternalLink, FileText, Laptop, MapPin, Sparkles, Target } from "lucide-react";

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
  onOptimizeResume: (jobId: string, baselineResume: string) => Promise<Job>;
  onDownloadHarvardResume: (jobId: string, baselineResume: string, resumeFile?: File | null) => Promise<void>;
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

export function JobDetailsDialog({ job, isOpen, isSaving, onOpenChange, onSaveEmailRule, onOptimizeResume, onDownloadHarvardResume }: JobDetailsDialogProps) {
  const [baselineResume, setBaselineResume] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [optimizerError, setOptimizerError] = useState("");

  useEffect(() => {
    setOptimizerError("");
  }, [job?.id]);

  if (!job) return null;
  const tech = Array.isArray(job.primary_tech_stack) ? job.primary_tech_stack.filter(Boolean) : [];
  const isInterviewing = String(job.status || "").toLowerCase() === "interviewing";
  const hasInterviewPrep = Boolean(job.interview_prep_json);
  const isGeneratingPrep = isInterviewing && !hasInterviewPrep && Boolean(isSaving);
  const resumeTweaks = job.resume_tweaks_json;
  const keywordsToAdd = Array.isArray(resumeTweaks?.keywords_to_add) ? resumeTweaks.keywords_to_add.filter(Boolean) : [];
  const bulletTweaks = Array.isArray(resumeTweaks?.bullet_tweaks) ? resumeTweaks.bullet_tweaks.filter((item) => item?.original && item?.optimized) : [];
  const canOptimizeResume = baselineResume.trim().length > 0 && !isSaving;
  const canDownloadHarvardResume = (baselineResume.trim().length > 0 || Boolean(resumeFile)) && !isSaving;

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

              <section className="grid gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-950">
                    <Target className="h-4 w-4" aria-hidden="true" />
                    🎯 Target Resume Optimizer
                  </h3>
                  <p className="mt-1 text-sm text-amber-900/80">Tailor a generic resume against this saved job description.</p>
                </div>

                <label className="grid gap-2 text-sm font-medium text-amber-950">
                  Paste your generic plain text resume contents here:
                  <textarea
                    className="min-h-36 w-full resize-y rounded-md border border-amber-200 bg-background px-3 py-2 text-sm font-normal leading-6 text-foreground shadow-sm outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
                    placeholder="Paste resume summary, skills, and experience bullets here."
                    value={baselineResume}
                    onChange={(event) => {
                      setBaselineResume(event.target.value);
                      setOptimizerError("");
                    }}
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-amber-950">
                  Or upload an existing DOCX resume:
                  <input
                    className="w-full rounded-md border border-amber-200 bg-background px-3 py-2 text-sm font-normal text-foreground shadow-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium"
                    type="file"
                    accept=".docx,.txt"
                    onChange={(event) => {
                      setResumeFile(event.target.files?.[0] || null);
                      setOptimizerError("");
                    }}
                  />
                </label>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Button
                    className="w-full sm:w-fit"
                    disabled={!canOptimizeResume}
                    onClick={async () => {
                      try {
                        setOptimizerError("");
                        await onOptimizeResume(job.id, baselineResume);
                      } catch {
                        setOptimizerError("Resume optimization failed. Check provider API key and backend logs.");
                      }
                    }}
                  >
                    <Sparkles className={isSaving ? "h-4 w-4 animate-pulse motion-reduce:animate-none" : "h-4 w-4"} aria-hidden="true" />
                    {isSaving ? "Optimizing Resume..." : "✨ Optimize Resume"}
                  </Button>
                  <Button
                    className="w-full sm:w-fit"
                    variant="outline"
                    disabled={!canDownloadHarvardResume}
                    onClick={async () => {
                      try {
                        setOptimizerError("");
                        await onDownloadHarvardResume(job.id, baselineResume, resumeFile);
                      } catch {
                        setOptimizerError("Harvard resume download failed. Check provider API key and backend logs.");
                      }
                    }}
                  >
                    <FileText className={isSaving ? "h-4 w-4 animate-pulse motion-reduce:animate-none" : "h-4 w-4"} aria-hidden="true" />
                    {isSaving ? "Building DOCX..." : "Download Harvard DOCX"}
                  </Button>
                  {optimizerError ? <p className="text-sm text-destructive">{optimizerError}</p> : null}
                </div>

                {keywordsToAdd.length || bulletTweaks.length ? (
                  <div className="grid gap-4 rounded-md border border-amber-200 bg-background p-4">
                    {keywordsToAdd.length ? (
                      <div className="grid gap-2">
                        <h4 className="text-sm font-semibold">High-priority keywords to inject</h4>
                        <div className="flex flex-wrap gap-2">
                          {keywordsToAdd.map((keyword) => (
                            <Badge key={keyword} variant="secondary" className="rounded-md">
                              {keyword}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {bulletTweaks.length ? (
                      <div className="grid gap-2">
                        <h4 className="text-sm font-semibold">Experience bullet improvements</h4>
                        <div className="grid gap-3">
                          {bulletTweaks.map((tweak, index) => (
                            <div key={`${tweak.original}-${index}`} className="grid gap-2 rounded-md border p-3 md:grid-cols-2">
                              <div>
                                <p className="text-xs font-semibold uppercase text-muted-foreground">Before</p>
                                <p className="mt-1 text-sm leading-6">{tweak.original}</p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold uppercase text-muted-foreground">After</p>
                                <p className="mt-1 text-sm leading-6">{tweak.optimized}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </section>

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
