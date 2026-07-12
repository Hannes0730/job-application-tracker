import { AlertTriangle, Ban, Handshake, Trophy } from "lucide-react";

import type { Job } from "@/types/job";

interface FunnelAnalyticsProps {
  jobs: Job[];
}

function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}

function formatPercent(value: number): string {
  return `${value}%`;
}

function getInsight(responseYieldRate: number, offerConversionRate: number, applicationsSent: number): string {
  if (applicationsSent === 0) {
    return "Send or capture applications to unlock funnel insight. Once jobs move beyond saved, yield and conversion rates will update here.";
  }

  if (responseYieldRate < 15) {
    return "Response yield is below 15%. Check extension scraping stack keywords and tune applicant keyword tracking so saved roles better match your resume signal.";
  }

  if (offerConversionRate < 20) {
    return "Interviews are converting slowly. Review interview prep notes, recent rejection patterns, and role fit before the next screen.";
  }

  return "Funnel health looks strong. Keep prioritizing roles that reach interviews and track declined offers separately so wins stay visible.";
}

export function FunnelAnalytics({ jobs }: FunnelAnalyticsProps) {
  const totalTracked = jobs.length;
  const applicationsSent = jobs.filter((job) => job.status !== "saved").length;
  const interviewsReached = jobs.filter((job) => ["interviewing", "offer", "offer_declined"].includes(String(job.status))).length;
  const activeOffers = jobs.filter((job) => job.status === "offer").length;
  const offersDeclined = jobs.filter((job) => job.status === "offer_declined").length;
  const companyRejections = jobs.filter((job) => job.status === "rejected").length;
  const withdrawnBeforeOffer = jobs.filter((job) => job.status === "closed" || job.status === "archived").length;
  const offersGenerated = activeOffers + offersDeclined;

  const responseYieldRate = percent(interviewsReached, applicationsSent);
  const offerConversionRate = percent(offersGenerated, interviewsReached);
  const widestFunnelValue = Math.max(applicationsSent, interviewsReached, offersGenerated, 1);

  const funnelSteps = [
    {
      label: "Total Applications",
      value: applicationsSent,
      width: Math.max(percent(applicationsSent, widestFunnelValue), 18),
      barClass: "bg-blue-500"
    },
    {
      label: "Interviews Reached",
      value: interviewsReached,
      width: Math.max(percent(interviewsReached, widestFunnelValue), interviewsReached > 0 ? 18 : 8),
      barClass: "bg-violet-500"
    },
    {
      label: "Offers Generated",
      value: offersGenerated,
      width: Math.max(percent(offersGenerated, widestFunnelValue), offersGenerated > 0 ? 18 : 8),
      barClass: "bg-emerald-500"
    }
  ];

  const outcomeCards = [
    {
      title: "Active Offers",
      value: activeOffers,
      description: "Open offers still in play",
      Icon: Trophy,
      className: "border-emerald-200 bg-emerald-50 text-emerald-700"
    },
    {
      title: "Offers You Declined",
      value: offersDeclined,
      description: "Wins you turned down",
      Icon: Handshake,
      className: "border-amber-200 bg-amber-50 text-amber-700"
    },
    {
      title: "Company Rejections",
      value: companyRejections,
      description: "Closed by employer decision",
      Icon: Ban,
      className: "border-rose-200 bg-rose-50 text-rose-700"
    }
  ];

  return (
    <section className="grid gap-4" aria-label="Pipeline funnel analytics">
      <div className="grid gap-3 md:grid-cols-3">
        {outcomeCards.map(({ title, value, description, Icon, className }) => (
          <div key={title} className="rounded-lg border bg-card p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-muted-foreground">{title}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
              </div>
              <div className={`rounded-md border p-2 ${className}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-base font-semibold">Application funnel</h3>
              <p className="text-sm text-muted-foreground">From sent applications to interviews and generated offers.</p>
            </div>
            <p className="text-sm text-muted-foreground">{totalTracked} total tracked</p>
          </div>

          <div className="grid gap-4">
            {funnelSteps.map((step) => (
              <div key={step.label} className="grid gap-2">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{step.label}</span>
                  <span className="text-muted-foreground">{step.value}</span>
                </div>
                <div className="h-9 rounded-md bg-muted">
                  <div
                    className={`flex h-full items-center justify-end rounded-md px-3 text-xs font-semibold text-white ${step.barClass}`}
                    style={{ width: `${step.width}%` }}
                  >
                    {step.value}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-3">
          <div className="rounded-lg border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">Response Yield Rate</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{formatPercent(responseYieldRate)}</p>
            <p className="mt-1 text-sm text-muted-foreground">Resume impact from applications sent.</p>
          </div>
          <div className="rounded-lg border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">Offer Conversion Rate</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{formatPercent(offerConversionRate)}</p>
            <p className="mt-1 text-sm text-muted-foreground">Interview performance across active and declined offers.</p>
          </div>
          <div className="rounded-lg border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">Withdrawn Before Offer</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{withdrawnBeforeOffer}</p>
            <p className="mt-1 text-sm text-muted-foreground">Closed or archived before offer stage.</p>
          </div>
        </div>
      </div>

      <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold">Smart market insight</h3>
          <p className="mt-1 text-sm">{getInsight(responseYieldRate, offerConversionRate, applicationsSent)}</p>
        </div>
      </div>
    </section>
  );
}
