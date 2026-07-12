import { Activity, AlertCircle, CheckCircle2, Info } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActivityItem } from "@/types/activity";

const activityIcons = {
  info: Info,
  success: CheckCircle2,
  warning: AlertCircle,
  error: AlertCircle
};

export function ActivityFeed({ activities }: { activities: ActivityItem[] }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Recent Activity
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {activities.map((activity) => {
            const Icon = activityIcons[activity.type];
            return (
              <li key={activity.id} className="flex items-start gap-2 text-sm text-muted-foreground">
                <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{activity.message}</span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
