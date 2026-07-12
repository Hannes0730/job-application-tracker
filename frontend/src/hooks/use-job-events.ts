"use client";

import { useEffect, useRef } from "react";

import { API_BASE_URL } from "@/lib/constants";
import { logger } from "@/lib/logger";

interface UseJobEventsOptions {
  onJobsChanged: (reason: string) => void;
}

export function useJobEvents({ onJobsChanged }: UseJobEventsOptions) {
  const callbackRef = useRef(onJobsChanged);

  useEffect(() => {
    callbackRef.current = onJobsChanged;
  }, [onJobsChanged]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.EventSource) {
      logger.warn("frontend.jobs.events.unsupported");
      return;
    }

    const eventSource = new EventSource(`${API_BASE_URL}/api/v1/jobs/events`);
    logger.info("frontend.jobs.events.connecting", { apiBaseUrl: API_BASE_URL });

    eventSource.addEventListener("open", () => {
      logger.info("frontend.jobs.events.connected", { apiBaseUrl: API_BASE_URL });
    });

    eventSource.addEventListener("jobs.changed", (event) => {
      let eventType = "unknown";

      try {
        const parsed = JSON.parse(event.data) as { type?: string };
        eventType = parsed.type || eventType;
      } catch (error) {
        logger.warn("frontend.jobs.events.parse_failed", { error: logger.errorDetails(error) });
      }

      callbackRef.current(eventType);
    });

    eventSource.addEventListener("error", () => {
      logger.warn("frontend.jobs.events.disconnected");
    });

    return () => {
      eventSource.close();
      logger.info("frontend.jobs.events.closed");
    };
  }, []);
}
