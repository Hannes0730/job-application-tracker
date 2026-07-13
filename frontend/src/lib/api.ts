import { API_BASE_URL } from "@/lib/constants";
import type { Job, JobResponse, JobsResponse } from "@/types/job";

export type AIProvider = "gemini" | "openai";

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

export async function optimizeResume(jobId: string, payload: { provider: AIProvider; baseline_resume: string }): Promise<Job> {
  const data = await parseJson<JobResponse>(
    await fetch(`${API_BASE_URL}/api/v1/jobs/${jobId}/optimize-resume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }),
    "Resume optimization"
  );
  return data.job;
}

export async function downloadHarvardResume(jobId: string, payload: { provider: AIProvider; baseline_resume: string; resume_file?: File | null }): Promise<{ blob: Blob; filename: string }> {
  const formData = new FormData();
  formData.set("provider", payload.provider);
  formData.set("baseline_resume", payload.baseline_resume);

  if (payload.resume_file) {
    formData.set("resume_file", payload.resume_file);
  }

  const response = await fetch(`${API_BASE_URL}/api/v1/jobs/${jobId}/optimize-resume/document`, {
    method: "POST",
    body: formData
  });

  if (!response.ok) {
    throw new Error(`Harvard resume download failed with HTTP ${response.status}`);
  }

  const contentDisposition = response.headers.get("Content-Disposition") || "";
  const filenameMatch = contentDisposition.match(/filename="([^"]+)"/);
  return {
    blob: await response.blob(),
    filename: filenameMatch?.[1] || "Harvard-Resume.docx"
  };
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
