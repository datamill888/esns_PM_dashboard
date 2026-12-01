import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { addDays, fmtShort } from "@/lib/dates";
import { cn } from "@/lib/format";
import { getJobs, getSessionInfo } from "@/lib/api/pm.functions";
import { OverviewTab } from "@/components/OverviewTab";
import { CommitmentsTab } from "@/components/CommitmentsTab";
import { InvoicingTab } from "@/components/InvoicingTab";
import { TrackerTab } from "@/components/TrackerTab";
import { JobPicker } from "@/components/JobPicker";
import { DrillProvider } from "@/components/Drill";

const TABS = [
  { id: "overview", label: "PM Dashboard" },
  { id: "po", label: "PO & SC" },
  { id: "invoicing", label: "Invoicing" },
  { id: "tracker", label: "Cost Performance Tracker" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const searchSchema = z.object({
  job: z.string().optional(),
  asOf: isoDate.optional(),
  tab: z.enum(["overview", "po", "invoicing", "tracker"]).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const Route = createFileRoute("/")({
  validateSearch: (s) => searchSchema.parse(s),
  loader: async () => {
    const [jobs, session] = await Promise.all([getJobs(), getSessionInfo()]);
    return { jobs, session };
  },
  component: Dashboard,
});

function Dashboard() {
  const { jobs, session } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });

  // Default "As of" = past Sunday, computed on the server so SSR and client match.
  const asOf = search.asOf ?? session.pastSunday;
  const tab: TabId = search.tab ?? "overview";
  const jobId = search.job ?? "";
  const job = jobs.items.find((j) => j.jobId === jobId);

  const set = (patch: Partial<z.infer<typeof searchSchema>>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  const initials = (session.user ?? "")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 shadow-[0_2px_12px_-6px_rgb(11_58_91/0.35)]">
        {/* brand bar */}
        <div className="bg-white">
          <div className="mx-auto flex max-w-[1680px] items-center gap-5 px-4 py-2.5 sm:px-6">
            <img src="/brand/esns-logo.png" alt="EnergySolutions Nuclear Services" className="h-11 w-auto sm:h-12" />
            <span className="hidden h-9 w-px bg-line sm:block" />
            <div className="hidden min-w-0 sm:block">
              <div className="truncate text-[17px] leading-tight font-bold text-navy">Project Manager Dashboard</div>
              <div className="text-[11.5px] text-sub">Project Controls · Penta job cost, commitments &amp; invoicing</div>
            </div>
            <div className="ml-auto flex items-center gap-3">
              {jobs.source === "demo" && (
                <span className="rounded-full bg-gold/90 px-2.5 py-0.5 text-[11px] font-semibold text-navy" title="No Incorta SQL endpoint configured — showing sample data">
                  DEMO DATA
                </span>
              )}
              {jobs.source === "incorta" && (
                <span className="hidden items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[11.5px] text-sub md:flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-green" />
                  Live from Incorta
                </span>
              )}
              {session.user && (
                <span className="flex items-center gap-2 text-[12px] text-sub" title={session.user}>
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-[12px] font-bold text-white">{initials || "PM"}</span>
                  <span className="hidden max-w-[180px] truncate lg:inline">{session.user}</span>
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="brand-stripe h-[3px]" />

        {/* context bar: job + date + sections */}
        <div className="bg-gradient-to-r from-navy to-navy-2 text-white">
          <div className="mx-auto flex max-w-[1680px] flex-wrap items-end gap-x-6 gap-y-2 px-4 pt-3 sm:px-6">
            <label className="flex flex-col gap-1 pb-3 text-[10.5px] font-semibold tracking-[0.08em] text-white/60 uppercase">
              Job
              <JobPicker jobs={jobs.items} value={jobId} onChange={(job) => set({ job })} />
            </label>
            <label className="flex flex-col gap-1 pb-3 text-[10.5px] font-semibold tracking-[0.08em] text-white/60 uppercase">
              As of
              <input
                type="date"
                className="h-9 rounded-md border border-white/20 bg-white px-2 text-[13px] font-medium text-ink normal-case"
                value={asOf}
                onChange={(e) => set({ asOf: e.target.value || undefined })}
              />
            </label>

            <nav className="ml-auto flex gap-1 overflow-x-auto" aria-label="Dashboard sections">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => set({ tab: t.id === "overview" ? undefined : t.id })}
                  aria-current={tab === t.id ? "page" : undefined}
                  className={cn(
                    "relative whitespace-nowrap rounded-t-lg px-4 py-2.5 text-[13px] font-semibold transition-colors",
                    tab === t.id ? "bg-canvas text-navy" : "text-white/75 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {t.label}
                  {tab === t.id && <span className="brand-stripe absolute inset-x-3 top-0 h-[3px] rounded-b" />}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-5 sm:px-6">
        {!job ? (
          <div className="rise mx-auto mt-14 max-w-xl overflow-hidden rounded-2xl border border-line bg-panel text-center shadow-[var(--shadow-card)]">
            <div className="brand-stripe h-1" />
            <div className="px-8 pt-10 pb-9">
              <img src="/brand/esns-mark.png" alt="" className="mx-auto h-12 w-auto" />
              <h1 className="mt-5 text-[22px] font-bold text-navy">Welcome to the PM Dashboard</h1>
              <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-sub">
                Choose a job above to see its cost performance, commitments, invoicing and weekly tracker. Every figure is live from
                Penta through Incorta, and you can click any underlined value to see the transactions behind it.
              </p>
              <p className="mt-4 text-[12.5px] text-sub">
                Figures are as of <span className="font-semibold text-navy">{fmtShort(asOf)}</span> · {jobs.items.length.toLocaleString("en-US")} active jobs
              </p>
            </div>
          </div>
        ) : (
          <DrillProvider jobId={job.jobId} asOf={asOf}>
            {tab === "overview" ? (
              <OverviewTab jobId={job.jobId} asOf={asOf} />
            ) : tab === "po" ? (
              <CommitmentsTab jobId={job.jobId} asOf={asOf} />
            ) : tab === "invoicing" ? (
              <InvoicingTab jobId={job.jobId} asOf={asOf} />
            ) : (
              <TrackerTab
                jobId={job.jobId}
                from={search.from ?? addDays(session.pastSunday, -12 * 7)}
                to={search.to ?? session.pastSunday}
                onPeriod={(from, to) => set({ from, to })}
              />
            )}
          </DrillProvider>
        )}
      </main>

      <footer className="border-t border-line bg-white/70">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[11.5px] text-sub sm:px-6">
          <img src="/brand/esns-mark.png" alt="" className="h-3.5 w-auto" />
          <span className="font-semibold text-navy">EnergySolutions Nuclear Services</span>
          <span>Project Controls</span>
          <span className="ml-auto">Source: Penta via Incorta · figures as of {fmtShort(asOf)}</span>
        </div>
      </footer>
    </div>
  );
}
