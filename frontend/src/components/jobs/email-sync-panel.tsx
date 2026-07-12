"use client";

import { useEffect, useState } from "react";
import { Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Job } from "@/types/job";

function guessedEmailRule(job: Job) {
  const company = String(job.company_name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

  return company ? `@${company}.com` : "";
}

interface EmailSyncPanelProps {
  job: Job;
  isSaving?: boolean;
  onSave: (jobId: string, rule: string) => Promise<Job>;
}

export function EmailSyncPanel({ job, isSaving, onSave }: EmailSyncPanelProps) {
  const [rule, setRule] = useState(job.tracked_email_rule || guessedEmailRule(job));

  useEffect(() => {
    setRule(job.tracked_email_rule || guessedEmailRule(job));
  }, [job]);

  async function handleSave() {
    const updatedJob = await onSave(job.id, rule.trim());
    setRule(updatedJob.tracked_email_rule || guessedEmailRule(updatedJob));
  }

  return (
    <section className="grid gap-3 rounded-lg border bg-muted/35 p-4" aria-label="Email status sync">
      <div className="flex items-start gap-3">
        <div className="rounded-md border bg-background p-2">
          <Mail className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-semibold">Email Status Sync</h3>
          <p className="text-sm text-muted-foreground">
            Automatically match job-related updates from a specific sender or company domain.
          </p>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <label className="sr-only" htmlFor={`email-rule-${job.id}`}>
          Email or domain wildcard
        </label>
        <Input
          id={`email-rule-${job.id}`}
          value={rule}
          onChange={(event) => setRule(event.target.value)}
          placeholder="Example: @company.com"
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="button" onClick={handleSave} disabled={isSaving}>
          {isSaving ? "Saving..." : "Save Sync Rule"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Use an exact sender like recruiter@company.com or a wildcard like @company.com.</p>
    </section>
  );
}
