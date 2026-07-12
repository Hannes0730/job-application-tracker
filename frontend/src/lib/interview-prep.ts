import type { InterviewPrepGuide, Job } from "@/types/job";

function listItems(items?: string[] | null, numbered = false) {
  const cleanItems = Array.isArray(items) ? items.filter(Boolean) : [];

  if (!cleanItems.length) {
    return numbered ? "1. No generated questions yet." : "- No generated topics yet.";
  }

  return cleanItems.map((item, index) => (numbered ? `${index + 1}. ${item}` : `- ${item}`)).join("\n");
}

function safeFilePart(value?: string | null) {
  return String(value || "Unknown")
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "Unknown";
}

export function downloadInterviewPrep(job: Job) {
  const prep: InterviewPrepGuide = job.interview_prep_json || {};
  const title = job.title || "Untitled job";
  const company = job.company_name || "Unknown company";
  const content = [
    "=========================================",
    "TALENTPIPELINE: MOCK INTERVIEW PREP GUIDE",
    "=========================================",
    `Role: ${title} | Company: ${company}`,
    "",
    "CORE TECHNICAL TARGETS:",
    listItems(prep.core_topics),
    "",
    "PREDICTIVE TECHNICAL QUESTIONS:",
    listItems(prep.technical_questions, true),
    "",
    "BEHAVIORAL / CULTURAL QUESTIONS:",
    listItems(prep.behavioral_questions, true),
    ""
  ].join("\n");

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${safeFilePart(company)}-${safeFilePart(title)}-Prep.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
