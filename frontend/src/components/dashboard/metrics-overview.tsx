import { Activity, Bookmark, Send } from "lucide-react";

import { MetricCard } from "@/components/dashboard/metric-card";

interface MetricsOverviewProps {
  metrics: {
    savedJobs: number;
    applications: number;
    activeLeads: number;
  };
}

export function MetricsOverview({ metrics }: MetricsOverviewProps) {
  return (
    <section className="grid gap-3 sm:grid-cols-3" aria-label="Pipeline metrics">
      <MetricCard title="Saved Jobs" value={metrics.savedJobs} description="All opportunities currently loaded" icon={Bookmark} />
      <MetricCard title="Applications" value={metrics.applications} description="Jobs currently marked as applied" icon={Send} />
      <MetricCard title="Active Leads" value={metrics.activeLeads} description="Open opportunities still in motion" icon={Activity} />
    </section>
  );
}
