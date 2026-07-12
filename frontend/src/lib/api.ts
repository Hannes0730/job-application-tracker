import { API_BASE_URL } from "@/lib/constants";
import type { Job, JobResponse, JobsResponse } from "@/types/job";

async function parseJson<T>(response: Response, message: string): Promise<T> {
  if (!response.ok) {
    throw new Error(`${message} failed with HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function checkHealth(): Promise<boolean> {
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with HTTP ${response.status}`);
  }
  return true;
}

export async function getJobs(): Promise<Job[]> {
  const data = await parseJson<JobsResponse>(await fetch(`${API_BASE_URL}/api/v1/jobs`), "Jobs request");
  return Array.isArray(data.jobs) ? data.jobs : [];
}

export async function updateJob(jobId: string, payload: { status?: string; tracked_email_rule?: string }): Promise<Job> {
  const data = await parseJson<JobResponse>(
    await fetch(`${API_BASE_URL}/api/v1/jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }),
    "Job update"
  );
  return data.job;
}

export async function deleteJob(jobId: string): Promise<void> {
  await parseJson<{ ok: boolean }>(await fetch(`${API_BASE_URL}/api/v1/jobs/${jobId}`, { method: "DELETE" }), "Delete");
}

export async function deleteAllJobs(): Promise<number> {
  const data = await parseJson<{ ok: boolean; deleted_count: number }>(
    await fetch(`${API_BASE_URL}/api/v1/jobs`, { method: "DELETE" }),
    "Delete all"
  );
  return data.deleted_count || 0;
}
