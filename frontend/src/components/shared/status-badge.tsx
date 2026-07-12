import { Badge } from "@/components/ui/badge";
import { PIPELINE_STATUS_CONFIG, laneForStatus } from "@/lib/status-config";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const lane = laneForStatus(status);
  const config = PIPELINE_STATUS_CONFIG[lane];
  const Icon = config.icon;

  return (
    <Badge variant="outline" className={cn("gap-1.5 rounded-md", config.badgeClass, className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {config.label}
    </Badge>
  );
}
