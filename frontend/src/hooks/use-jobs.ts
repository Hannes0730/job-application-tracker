"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { checkHealth, deleteAllJobs, deleteJob, getJobs, updateJob } from "@/lib/api";
import { logger } from "@/lib/logger";
import { CLOSED_STATUSES, laneForStatus } from "@/lib/status-config";
import type { ActivityItem, ActivityType } from "@/types/activity";
import type { Job } from "@/types/job";

type ApiState = "checking" | "connected" | "offline";

const initialActivity: ActivityItem[] = [
  {
    id: "initial",
    message: "Dashboard initialized.",
    type: "info"
  }
];

function activityId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function useJobs() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>(initialActivity);
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingJobIds, setPendingJobIds] = useState<Set<string>>(new Set());
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const reloadTimer = useRef<number | null>(null);

  const appendActivity = useCallback((message: string, type: ActivityType = "info") => {
    setActivities((current) => [{ id: activityId(), message, type }, ...current].slice(0, 40));
  }, []);

  const refreshHealth = useCallback(async () => {
    setApiState("checking");
    logger.info("frontend.health_check.start");

    try {
      await checkHealth();
      setApiState("connected");
      appendActivity("Backend health check succeeded.", "success");
      logger.info("frontend.health_check.success");
    } catch (error) {
      setApiState("offline");
      appendActivity("Backend health check failed.", "error");
      logger.error("frontend.health_check.error", { error: logger.errorDetails(error) });
    }
  }, [appendActivity]);

  const loadJobs = useCallback(
    async (options: { announce?: boolean } = {}) => {
      const announce = options.announce !== false;
      setErrorMessage("");
      setIsRefreshing(true);
      logger.info("frontend.jobs.load.start");

      try {
        const loadedJobs = await getJobs();
        setJobs(loadedJobs);
        if (announce) {
          appendActivity(`Loaded ${loadedJobs.length} saved job${loadedJobs.length === 1 ? "" : "s"}.`, "success");
        }
        logger.info("frontend.jobs.load.success", { count: loadedJobs.length });
      } catch (error) {
        setErrorMessage("Unable to load saved jobs from the backend.");
        appendActivity("Unable to load saved jobs from the backend.", "error");
        logger.error("frontend.jobs.load.error", { error: logger.errorDetails(error) });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [appendActivity]
  );

  const scheduleRealtimeReload = useCallback(
    (reason: string) => {
      if (reloadTimer.current) {
        window.clearTimeout(reloadTimer.current);
      }

      reloadTimer.current = window.setTimeout(async () => {
        logger.info("frontend.jobs.realtime.reload", { reason });
        await loadJobs({ announce: false });
        appendActivity("Pipeline synced from backend update.", "success");
      }, 250);
    },
    [appendActivity, loadJobs]
  );

  const markPending = useCallback((jobId: string, isPending: boolean) => {
    setPendingJobIds((current) => {
      const next = new Set(current);
      if (isPending) {
        next.add(jobId);
      } else {
        next.delete(jobId);
      }
      return next;
    });
  }, []);

  const changeStatus = useCallback(
    async (jobId: string, status: string) => {
      const previousJobs = jobs;
      markPending(jobId, true);
      logger.info("frontend.job.status.update.start", { jobId, status });

      try {
        const updatedJob = await updateJob(jobId, { status });
        setJobs((current) => current.map((job) => (job.id === jobId ? updatedJob : job)));
        appendActivity(`Moved ${updatedJob.title || "job"} to ${laneForStatus(updatedJob.status)}.`, "success");
      } catch (error) {
        setJobs(previousJobs);
        appendActivity("Unable to update job status.", "error");
        logger.error("frontend.job.status.update.error", { jobId, error: logger.errorDetails(error) });
      } finally {
        markPending(jobId, false);
      }
    },
    [appendActivity, jobs, markPending]
  );

  const saveEmailRule = useCallback(
    async (jobId: string, trackedEmailRule: string) => {
      markPending(jobId, true);
      logger.info("frontend.job.email_sync_rule.update.start", { jobId, trackedEmailRule });

      try {
        const updatedJob = await updateJob(jobId, { tracked_email_rule: trackedEmailRule });
        setJobs((current) => current.map((job) => (job.id === jobId ? updatedJob : job)));
        appendActivity(`Saved email sync rule for ${updatedJob.title || "job"}.`, "success");
        return updatedJob;
      } catch (error) {
        appendActivity("Unable to save email sync rule.", "error");
        logger.error("frontend.job.email_sync_rule.update.error", { jobId, error: logger.errorDetails(error) });
        throw error;
      } finally {
        markPending(jobId, false);
      }
    },
    [appendActivity, markPending]
  );

  const removeJob = useCallback(
    async (job: Job) => {
      markPending(job.id, true);
      logger.warn("frontend.job.delete.start", { jobId: job.id });

      try {
        await deleteJob(job.id);
        setJobs((current) => current.filter((item) => item.id !== job.id));
        appendActivity(`Deleted ${job.title || "job"}.`, "success");
      } catch (error) {
        appendActivity("Unable to delete job.", "error");
        logger.error("frontend.job.delete.error", { jobId: job.id, error: logger.errorDetails(error) });
      } finally {
        markPending(job.id, false);
      }
    },
    [appendActivity, markPending]
  );

  const removeAllJobs = useCallback(async () => {
    setIsDeletingAll(true);
    logger.warn("frontend.jobs.delete_all.start", { count: jobs.length });

    try {
      const deletedCount = await deleteAllJobs();
      setJobs([]);
      appendActivity(`Deleted ${deletedCount} saved job${deletedCount === 1 ? "" : "s"}.`, "success");
    } catch (error) {
      appendActivity("Unable to delete all jobs.", "error");
      logger.error("frontend.jobs.delete_all.error", { error: logger.errorDetails(error) });
    } finally {
      setIsDeletingAll(false);
    }
  }, [appendActivity, jobs.length]);

  const metrics = useMemo(
    () => ({
      savedJobs: jobs.length,
      applications: jobs.filter((job) => job.status === "applied").length,
      activeLeads: jobs.filter((job) => !CLOSED_STATUSES.has(String(job.status || "").toLowerCase())).length
    }),
    [jobs]
  );

  return {
    jobs,
    metrics,
    activities,
    apiState,
    isLoading,
    isRefreshing,
    errorMessage,
    pendingJobIds,
    isDeletingAll,
    appendActivity,
    refreshHealth,
    loadJobs,
    scheduleRealtimeReload,
    changeStatus,
    saveEmailRule,
    removeJob,
    removeAllJobs
  };
}
