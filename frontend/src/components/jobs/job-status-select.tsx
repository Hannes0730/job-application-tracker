"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LANE_ORDER, PIPELINE_STATUS_CONFIG, laneForStatus } from "@/lib/status-config";

interface JobStatusSelectProps {
  status?: string | null;
  disabled?: boolean;
  onChange: (status: string) => void;
}

export function JobStatusSelect({ status, disabled, onChange }: JobStatusSelectProps) {
  return (
    <Select value={laneForStatus(status)} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className="h-8 w-[8.25rem] text-xs" aria-label="Job status">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LANE_ORDER.map((lane) => (
          <SelectItem key={lane} value={lane}>
            {PIPELINE_STATUS_CONFIG[lane].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
