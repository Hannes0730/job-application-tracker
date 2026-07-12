import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-muted", className)} />;
}

export function BoardSkeleton() {
  return (
    <div className="flex gap-4 overflow-hidden">
      {Array.from({ length: 5 }).map((_, laneIndex) => (
        <div key={laneIndex} className="w-[19rem] shrink-0 rounded-lg border bg-card p-3">
          <Skeleton className="mb-4 h-5 w-32" />
          <div className="grid gap-3">
            {Array.from({ length: laneIndex === 0 ? 3 : 2 }).map((__, cardIndex) => (
              <div key={cardIndex} className="rounded-lg border bg-background p-4">
                <Skeleton className="mb-3 h-4 w-4/5" />
                <Skeleton className="mb-2 h-3 w-3/5" />
                <Skeleton className="h-16 w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
