export type ActivityType = "info" | "success" | "warning" | "error";

export interface ActivityItem {
  id: string;
  message: string;
  type: ActivityType;
}
