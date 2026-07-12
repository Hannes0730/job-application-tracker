import { Loader2, Wifi, WifiOff } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type ApiState = "checking" | "connected" | "offline";

export function ApiStatusBadge({ state }: { state: ApiState }) {
  const config = {
    checking: {
      label: "Checking connection",
      icon: Loader2,
      className: "border-amber-200 bg-amber-50 text-amber-800",
      iconClass: "animate-spin motion-reduce:animate-none"
    },
    connected: {
      label: "Connected",
      icon: Wifi,
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
      iconClass: ""
    },
    offline: {
      label: "Offline",
      icon: WifiOff,
      className: "border-red-200 bg-red-50 text-red-800",
      iconClass: ""
    }
  }[state];
  const Icon = config.icon;

  return (
    <Badge variant="outline" className={cn("gap-1.5 rounded-md px-2.5 py-1", config.className)}>
      <Icon className={cn("h-3.5 w-3.5", config.iconClass)} aria-hidden="true" />
      {config.label}
    </Badge>
  );
}
