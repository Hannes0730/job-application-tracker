"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { FunnelAnalytics } from "@/components/dashboard/funnel-analytics";
import { MetricsOverview } from "@/components/dashboard/metrics-overview";
import { DeleteAllDialog } from "@/components/jobs/delete-all-dialog";
import { JobDetailsDialog } from "@/components/jobs/job-details-dialog";
import { KanbanBoard } from "@/components/jobs/kanban-board";
import { AppHeader } from "@/components/layout/app-header";
import { AppShell } from "@/components/layout/app-shell";
import { ErrorState } from "@/components/shared/error-state";
import { BoardSkeleton } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { useJobEvents } from "@/hooks/use-job-events";
import { useJobs } from "@/hooks/use-jobs";
import type { Job } from "@/types/job";

type DashboardView = "board" | "analytics";

export function DashboardClient() {
  const {
    jobs,
    metrics,
    activities,
    aiProvider,
    apiState,
    isLoading,
    isRefreshing,
    errorMessage,
    pendingJobIds,
    isDeletingAll,
    refreshHealth,
    loadJobs,
    scheduleRealtimeReload,
    setAiProvider,
    changeStatus,
    saveEmailRule,
    optimizeJobResume,
    downloadJobHarvardResume,
    removeJob,
    removeAllJobs
  } = useJobs();
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [activeView, setActiveView] = useState<DashboardView>("board");

  useJobEvents({ onJobsChanged: scheduleRealtimeReload });

  useEffect(() => {
    void refreshHealth();
    void loadJobs();
  }, [loadJobs, refreshHealth]);

  const currentSelectedJob = selectedJob ? jobs.find((job) => job.id === selectedJob.id) || selectedJob : null;

  return (
    <AppShell>
      <AppHeader
        apiState={apiState}
        aiProvider={aiProvider}
        isRefreshing={isRefreshing}
        onAiProviderChange={setAiProvider}
        onRefresh={() => {
          void refreshHealth();
          void loadJobs();
        }}
      />
      <div className="mx-auto grid max-w-[1800px] gap-5 px-4 py-5 sm:px-6 lg:px-8">
        <section className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-medium text-primary">Pipeline board</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">Track every opportunity from capture to close</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Saved jobs, applications, email updates, and hiring outcomes in one focused workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void loadJobs()} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "h-4 w-4 animate-spin motion-reduce:animate-none" : "h-4 w-4"} aria-hidden="true" />
              Refresh
            </Button>
            <DeleteAllDialog count={jobs.length} disabled={isDeletingAll} onDeleteAll={removeAllJobs} />
          </div>
        </section>

        <MetricsOverview metrics={metrics} />

        <div className="border-b">
          <div className="flex gap-5" role="tablist" aria-label="Dashboard view">
            {[
              { value: "board", label: "Board" },
              { value: "analytics", label: "Analytics" }
            ].map((tab) => {
              const isActive = activeView === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={
                    isActive
                      ? "border-b-2 border-primary px-1 pb-3 text-sm font-semibold text-primary"
                      : "border-b-2 border-transparent px-1 pb-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                  }
                  onClick={() => setActiveView(tab.value as DashboardView)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {errorMessage ? <ErrorState message={errorMessage} /> : null}

        {activeView === "board" ? (
          <section className="rounded-lg border bg-card p-3 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <div>
                <h3 className="text-base font-semibold">Hiring pipeline</h3>
                <p className="text-sm text-muted-foreground">Move jobs with the status selector or let email sync update them automatically.</p>
              </div>
            </div>
            {isLoading ? (
              <BoardSkeleton />
            ) : (
              <KanbanBoard
                jobs={jobs}
                pendingJobIds={pendingJobIds}
                onStatusChange={(jobId, status) => void changeStatus(jobId, status)}
                onViewDetails={setSelectedJob}
                onDelete={(job) => void removeJob(job)}
              />
            )}
          </section>
        ) : (
          <FunnelAnalytics jobs={jobs} />
        )}

        <ActivityFeed activities={activities} />
      </div>

      <JobDetailsDialog
        job={currentSelectedJob}
        isOpen={Boolean(selectedJob)}
        isSaving={currentSelectedJob ? pendingJobIds.has(currentSelectedJob.id) : false}
        onOpenChange={(open) => !open && setSelectedJob(null)}
        onSaveEmailRule={saveEmailRule}
        onOptimizeResume={optimizeJobResume}
        onDownloadHarvardResume={downloadJobHarvardResume}
      />
    </AppShell>
  );
}
