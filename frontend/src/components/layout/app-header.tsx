"use client";

import { BriefcaseBusiness, RefreshCw } from "lucide-react";

import { ApiStatusBadge } from "@/components/shared/api-status-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ApiState = "checking" | "connected" | "offline";

interface AppHeaderProps {
  apiState: ApiState;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function AppHeader({ apiState, isRefreshing, onRefresh }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/82">
      <div className="mx-auto flex max-w-[1800px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-card shadow-sm">
            <BriefcaseBusiness className="h-5 w-5 text-primary" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight">TalentPipeline</h1>
            <p className="text-sm text-muted-foreground">Application tracking workspace</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ApiStatusBadge state={apiState} />
          <Button variant="outline" size="sm" onClick={onRefresh} disabled={isRefreshing}>
            <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>
    </header>
  );
}
