import { Archive, Bookmark, Clock3, Send, Trophy } from "lucide-react";

export const LANE_ORDER = ["saved", "applied", "interviewing", "offer", "closed"] as const;
export type LaneStatus = (typeof LANE_ORDER)[number];
export const STATUS_OPTIONS = LANE_ORDER;
export const CLOSED_STATUSES = new Set(["closed", "rejected", "archived", "offer_declined"]);

export const PIPELINE_STATUS_CONFIG = {
  saved: {
    label: "Saved",
    icon: Bookmark,
    laneAccent: "bg-slate-400",
    badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
    tintClass: "bg-slate-50/70"
  },
  applied: {
    label: "Applied",
    icon: Send,
    laneAccent: "bg-blue-500",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
    tintClass: "bg-blue-50/60"
  },
  interviewing: {
    label: "Interviewing",
    icon: Clock3,
    laneAccent: "bg-violet-500",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-700",
    tintClass: "bg-violet-50/60"
  },
  offer: {
    label: "Offer",
    icon: Trophy,
    laneAccent: "bg-emerald-500",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
    tintClass: "bg-emerald-50/60"
  },
  closed: {
    label: "Closed",
    icon: Archive,
    laneAccent: "bg-zinc-400",
    badgeClass: "border-zinc-200 bg-zinc-50 text-zinc-700",
    tintClass: "bg-zinc-50/60"
  }
} satisfies Record<LaneStatus, object>;

export function laneForStatus(status?: string | null): LaneStatus {
  const normalized = String(status || "saved").toLowerCase();
  if (CLOSED_STATUSES.has(normalized)) {
    return "closed";
  }
  return LANE_ORDER.includes(normalized as LaneStatus) ? (normalized as LaneStatus) : "saved";
}

export function statusLabel(status?: string | null): string {
  return PIPELINE_STATUS_CONFIG[laneForStatus(status)].label;
}

export function formatDate(value?: string | null): string {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(parsed);
}
