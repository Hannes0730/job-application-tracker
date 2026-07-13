export interface Job {
  id: string;
  title?: string | null;
  company_name?: string | null;
  location?: string | null;
  source_platform?: string | null;
  source_url?: string | null;
  work_arrangement?: string | null;
  work_arrangement_note?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  primary_tech_stack?: string[] | null;
  experience_required_years?: number | null;
  salary_metadata?: string | null;
  description?: string | null;
  status?: string | null;
  tracked_email_rule?: string | null;
  interview_prep_json?: InterviewPrepGuide | null;
  resume_tweaks_json?: ResumeTweaks | null;
  harvard_resume_json?: HarvardResume | null;
}

export interface InterviewPrepGuide {
  core_topics?: string[] | null;
  technical_questions?: string[] | null;
  behavioral_questions?: string[] | null;
}

export interface ResumeTweaks {
  keywords_to_add?: string[] | null;
  bullet_tweaks?: ResumeBulletTweak[] | null;
}

export interface ResumeBulletTweak {
  original?: string | null;
  optimized?: string | null;
}

export interface HarvardResume {
  name?: string | null;
  contact_line?: string | null;
  education?: unknown[] | null;
  experience?: unknown[] | null;
  projects?: unknown[] | null;
  leadership?: unknown[] | null;
  additional?: unknown[] | null;
  skills?: Record<string, unknown> | null;
}

export interface JobsResponse {
  jobs: Job[];
}

export interface JobResponse {
  ok: boolean;
  job: Job;
}
