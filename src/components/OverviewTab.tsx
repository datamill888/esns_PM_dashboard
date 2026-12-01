/**
 * PM Dashboard (main page). Mirrors the original Incorta "PM Dashboard" tab, block
 * for block and column for column:
 *   1. Job details (transposed)        |  Total Project Performance (combo chart)
 *   2. Weekly Performance              (by cost type, this period vs last)
 *   3. Total Project Performance       (by cost type, averages, budget, remaining)
 *   4. Total Project Performance - Cost Codes
 *   5. Invoicing
 *   6. PO & SC                         (cost type > PO > line: spent, remaining)
 * A headline KPI strip sits on top. Every figure can be clicked through to its
 * transactions (see Drill.tsx).
 */
import { Fragment, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtShort, type ISODate } from "@/lib/dates";
import { money, money2, moneyCompact, pct, qty } from "@/lib/format";
import type { CommitmentRow, DrillRequest } from "@/lib/types";
import { getCommitments, getInvoices, getOverview } from "@/lib/api/pm.functions";
import { Drill, useDrill } from "./Drill";
import { Card, Delta, Empty, ErrorBox, Loading, Stat } from "./ui";

type CostReq = Extract<DrillRequest, { kind: "cost" }>;
const asOfNote = (asOf: ISODate) => `Distributed on or before ${fmtShort(asOf)}`;

export function OverviewTab({ jobId, asOf }: { jobId: string; asOf: ISODate }) {
  const openDrill = useDrill();
  const q = useQuery({ queryKey: ["overview", jobId, asOf], queryFn: () => getOverview({ data: { jobId, asOf } }) });
  const ar = useQuery({ queryKey: ["ar", jobId, asOf], queryFn: () => getInvoices({ data: { jobId, asOf } }) });
  const po = useQuery({ queryKey: ["po", jobId, asOf], queryFn: () => getCommitments({ data: { jobId, asOf } }) });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const h = d.header;

  const spend = d.byCostType.reduce((s, r) => s + r.spendToDate, 0);
  const budget = d.byCostType.reduce((s, r) => s + r.budget, 0);
  const period = d.weekly.reduce((s, r) => s + r.periodSpend, 0);
  const last = d.weekly.reduce((s, r) => s + r.lastPeriodSpend, 0);
  const days = Math.max(1, d.daysElapsed);
  const jc = (extra: Partial<CostReq> = {}): DrillRequest => ({ kind: "cost", types: ["JC"], capToAsOf: true, ...extra });
  const est = (extra: Partial<CostReq> = {}): DrillRequest => ({ kind: "cost", types: ["EST"], capToAsOf: true, ...extra });
  const wk = (w: ISODate) => `Week ending ${fmtShort(w)} · ${asOfNote(asOf)}`;
  const remaining = budget - spend;

  return (
    <div className="space-y-5">
      {/* headline */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Budget" tone="brand" value={<Drill title="Budget (EST) — all cost types" subtitle={asOfNote(asOf)} request={est()} value={budget}>{money(budget)}</Drill>} />
        <Stat
          label="Spend to Date"
          tone="ac"
          value={<Drill title="Spend to date (JC) — all cost types" subtitle={asOfNote(asOf)} request={jc()} value={spend}>{money(spend)}</Drill>}
          sub={budget ? <SpendMeter p={spend / budget} /> : "No budget loaded"}
        />
        <Stat
          label="Budget Remaining"
          tone={remaining >= 0 ? "ev" : "neutral"}
          value={money(remaining)}
          valueClass={remaining < 0 ? "text-bad" : undefined}
          sub={remaining < 0 ? "Over budget" : `${pct(budget ? remaining / budget : null)} of budget left`}
        />
        <Stat
          label="This Week"
          tone="fc"
          value={<Drill title="This week spend — all cost types" subtitle={wk(d.periodWeek)} request={jc({ weekEnding: d.periodWeek })} value={period}>{money(period)}</Drill>}
          sub={<>vs last week <Delta value={period - last} goodWhenPositive={false}>{(period - last >= 0 ? "+" : "") + money(period - last)}</Delta></>}
        />
        <Stat label="Avg Weekly Spend" value={money((spend / days) * 7)} sub={`${money(spend / days)}/day · ${money((spend / days) * 30)}/mo`} />
      </div>

      {/* 1. job details | total project performance chart */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.89fr)_minmax(0,1.11fr)]">
        <Card title="Job Details" right={h?.latestWeekEnding ? `Latest week ${fmtShort(h.latestWeekEnding)}` : undefined}>
          {h ? (
            <table className="w-full text-[13px]">
              <tbody>
                {(
                  [
                    ["Job Id", h.jobId],
                    ["Job Name", h.name],
                    ["Project Manager", h.projectManager],
                    ["Executive", h.executive],
                    ["Contract/PO/IWR #", h.contractRef],
                    ["Contract Type", h.contractType],
                    ["Market", h.market],
                    ["Work Type", h.workType],
                    ["Contract Status", h.contractStatus],
                    ["Job Date", fmtShort(h.jobDate)],
                    ["Week Ending", fmtShort(h.latestWeekEnding)],
                  ] as const
                ).map(([k, v]) => (
                  <tr key={k} className="border-t border-white/10 first:border-t-0">
                    <th scope="row" className="w-[42%] bg-thead px-4 py-[7px] text-left text-[12px] font-semibold text-white">{k}</th>
                    <td className="border-b border-line/60 px-4 py-[7px] font-medium text-ink">{v || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Job details aren&apos;t available for this job.</Empty>
          )}
        </Card>

        <Card title="Total Project Performance" right="click a week for its transactions">
          {d.trend.length === 0 ? (
            <Empty>No spend recorded yet.</Empty>
          ) : (
            <TrendChart
              trend={d.trend}
              onWeek={(w, v) =>
                openDrill?.({
                  title: `Total spend — week ending ${fmtShort(w)}`,
                  subtitle: "All cost types, every actual (JC) line posted to this week",
                  request: { kind: "cost", types: ["JC"], weekEnding: w },
                  clickedValue: v,
                })
              }
            />
          )}
        </Card>
      </div>

      {/* 2. weekly performance */}
      <Card title="Weekly Performance" right={`Week ending ${fmtShort(d.periodWeek)} vs ${fmtShort(d.lastPeriodWeek)}`}>
        {d.weekly.length === 0 ? (
          <Empty>No spend recorded in the last two weeks.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="dtable">
              <thead>
                <tr>
                  <th>Job Id</th>
                  <th>Cost Type Cd</th>
                  <th>Cost Type Descr</th>
                  <th>Period - Weekly Spend</th>
                  <th>Last Period - Weekly Spend</th>
                  <th>Period Spend Change</th>
                  <th>Period Spend Change %</th>
                </tr>
              </thead>
              <tbody>
                {d.weekly.map((r) => {
                  const ch = r.periodSpend - r.lastPeriodSpend;
                  return (
                    <tr key={r.costType}>
                      <td className="c">{jobId}</td>
                      <td className="c font-semibold">{r.costType}</td>
                      <td>{r.costTypeDescr}</td>
                      <td className="num r">
                        <Drill title={`Period spend — ${r.costType} ${r.costTypeDescr}`} subtitle={wk(d.periodWeek)} request={jc({ costTypes: [r.costType], weekEnding: d.periodWeek })} value={r.periodSpend}>
                          {money2(r.periodSpend)}
                        </Drill>
                      </td>
                      <td className="num r">
                        <Drill title={`Last period spend — ${r.costType} ${r.costTypeDescr}`} subtitle={wk(d.lastPeriodWeek)} request={jc({ costTypes: [r.costType], weekEnding: d.lastPeriodWeek })} value={r.lastPeriodSpend}>
                          {money2(r.lastPeriodSpend)}
                        </Drill>
                      </td>
                      <td className="r"><Delta value={ch} goodWhenPositive={false}>{money2(ch)}</Delta></td>
                      <td className="r"><Delta value={ch} goodWhenPositive={false}>{r.lastPeriodSpend ? pct2(ch / r.lastPeriodSpend) : "—"}</Delta></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Total</td>
                  <td className="num r">
                    <Drill title="Period spend — all cost types" subtitle={wk(d.periodWeek)} request={jc({ weekEnding: d.periodWeek })} value={period}>{money2(period)}</Drill>
                  </td>
                  <td className="num r">
                    <Drill title="Last period spend — all cost types" subtitle={wk(d.lastPeriodWeek)} request={jc({ weekEnding: d.lastPeriodWeek })} value={last}>{money2(last)}</Drill>
                  </td>
                  <td className="r"><Delta value={period - last} goodWhenPositive={false}>{money2(period - last)}</Delta></td>
                  <td className="r"><Delta value={period - last} goodWhenPositive={false}>{last ? pct2((period - last) / last) : "—"}</Delta></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {/* 3. total project performance by cost type */}
      <Card title="Total Project Performance" right="by cost type">
        <PerfTable
          rows={d.byCostType.map((r) => ({ key: r.costType, code: r.costType, descr: r.costTypeDescr, spend: r.spendToDate, budget: r.budget }))}
          days={days}
          jobId={jobId}
          asOf={asOf}
          variant="costType"
        />
      </Card>

      {/* 4. cost codes */}
      <Card title="Total Project Performance - Cost Codes">
        <PerfTable
          rows={d.byCostCode.map((r) => ({ key: r.costCode, code: r.costCode, descr: r.costCodeDescr, spend: r.spendToDate, budget: r.budget }))}
          days={days}
          jobId={jobId}
          asOf={asOf}
          variant="costCode"
        />
      </Card>

      {/* 5. invoicing */}
      <Card title="Invoicing" right="AR accounts 115010 · 115031 · 115040">
        {ar.isPending ? (
          <div className="skeleton m-4 h-24" />
        ) : ar.isError ? (
          <div className="p-4">
            <ErrorBox error={ar.error} onRetry={() => ar.refetch()} />
          </div>
        ) : (
          <InvoiceTable rows={ar.data.rows} asOf={asOf} />
        )}
      </Card>

      {/* 6. PO & SC */}
      <Card title="PO & SC" right="by cost type, PO / subcontract and line">
        {po.isPending ? (
          <div className="skeleton m-4 h-24" />
        ) : po.isError ? (
          <div className="p-4">
            <ErrorBox error={po.error} onRetry={() => po.refetch()} />
          </div>
        ) : (
          <CommitmentSummary rows={po.data.rows} asOf={asOf} />
        )}
      </Card>
    </div>
  );
}

const pct2 = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(2)}%` : "—");

function SpendMeter({ p }: { p: number }) {
  const w = Math.min(100, Math.max(0, p * 100));
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
        <span className={`block h-full ${p > 1 ? "bg-bad" : p > 0.9 ? "bg-fc" : "bg-brand"}`} style={{ width: `${w}%` }} />
      </span>
      <span className="num">{pct(p)} of budget</span>
    </span>
  );
}

/* ---------------- Total Project Performance combo chart ---------------- */

function TrendChart({
  trend,
  onWeek,
}: {
  trend: { weekEnding: ISODate; spend: number; budget: number | null }[];
  onWeek: (w: ISODate, v: number) => void;
}) {
  const data = useMemo(() => {
    let cum = 0;
    return trend.map((t) => {
      cum += t.spend;
      return { ...t, cumulative: Math.round(cum * 100) / 100 };
    });
  }, [trend]);
  const hasBudget = data.some((x) => x.budget != null);
  return (
    <div className="h-[392px] px-2 pb-3">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 4 }}
          onClick={(e) => {
            const i = e?.activeTooltipIndex;
            const pt = i == null ? undefined : data[Number(i)];
            if (pt) onWeek(pt.weekEnding, pt.spend);
          }}
          style={{ cursor: "pointer" }}
        >
          <CartesianGrid stroke="#e6edf3" vertical={false} />
          <XAxis dataKey="weekEnding" tickFormatter={(v: string) => fmtShort(v).slice(0, -5)} tick={{ fontSize: 11, fill: "#5d6b7a" }} tickLine={false} axisLine={{ stroke: "#d7e1ea" }} minTickGap={20} />
          <YAxis yAxisId="cum" tickFormatter={(v: number) => moneyCompact(v)} tick={{ fontSize: 11, fill: "#5d6b7a" }} tickLine={false} axisLine={false} width={60} />
          <YAxis yAxisId="wk" orientation="right" tickFormatter={(v: number) => moneyCompact(v)} tick={{ fontSize: 11, fill: "#5d6b7a" }} tickLine={false} axisLine={false} width={56} />
          <Tooltip
            formatter={(v, name) => [money2(Number(v)), name]}
            labelFormatter={(l) => `Week ending ${fmtShort(String(l))}`}
            contentStyle={{ borderRadius: 8, border: "1px solid #d7e1ea", fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
          <Bar yAxisId="wk" dataKey="spend" name="Weekly Spend" fill="var(--color-brand)" radius={[3, 3, 0, 0]} maxBarSize={18} />
          <Line yAxisId="cum" type="monotone" dataKey="cumulative" name="Total Spend (cumulative)" stroke="var(--color-brand-green)" strokeWidth={2.5} dot={false} />
          {hasBudget && <Line yAxisId="cum" type="stepAfter" dataKey="budget" name="Budget" stroke="var(--color-navy)" strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------------- Total Project Performance tables ---------------- */

function PerfTable({
  rows,
  days,
  jobId,
  asOf,
  variant,
}: {
  rows: { key: string; code: string; descr: string; spend: number; budget: number }[];
  days: number;
  jobId: string;
  asOf: ISODate;
  variant: "costType" | "costCode";
}) {
  if (rows.length === 0) return <Empty>No budget or cost recorded for this job yet.</Empty>;
  const sub = asOfNote(asOf);
  const byType = variant === "costType";
  const label = byType ? "Cost Type" : "Cost Code";
  const req = (type: "JC" | "EST", code?: string): DrillRequest => ({
    kind: "cost",
    types: [type],
    capToAsOf: true,
    ...(code != null ? (byType ? { costTypes: [code] } : { costCode: code }) : {}),
  });
  const tSpend = rows.reduce((s, r) => s + r.spend, 0);
  const tBudget = rows.reduce((s, r) => s + r.budget, 0);
  return (
    <div className="max-h-[560px] overflow-auto">
      <table className="dtable">
        <thead>
          <tr>
            {byType && <th>Job Id</th>}
            <th>{byType ? "Cost Type Cd" : "Cc"}</th>
            <th>{byType ? "Cost Type Descr" : "CC Descr"}</th>
            {byType && (
              <>
                <th>Daily Average Spend $</th>
                <th>Weekly Average Spend $</th>
                <th>Monthly Average Spend $</th>
              </>
            )}
            <th>Total Spend to Date</th>
            <th>Budget</th>
            <th>Budget Remaining</th>
            <th className="min-w-[150px]">% Spent</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const rem = r.budget - r.spend;
            return (
              <tr key={r.key}>
                {byType && <td className="c">{jobId}</td>}
                <td className="c font-semibold">{r.code || "—"}</td>
                <td className="max-w-[320px] truncate" title={r.descr}>{r.descr}</td>
                {byType && (
                  <>
                    <td className="num r">{money2(r.spend / days)}</td>
                    <td className="num r">{money2((r.spend / days) * 7)}</td>
                    <td className="num r">{money2((r.spend / days) * 30)}</td>
                  </>
                )}
                <td className="num r">
                  <Drill title={`Total spend to date — ${label} ${r.code} ${r.descr}`} subtitle={sub} request={req("JC", r.code)} value={r.spend}>{money2(r.spend)}</Drill>
                </td>
                <td className="num r">
                  <Drill title={`Budget (EST) — ${label} ${r.code} ${r.descr}`} subtitle={sub} request={req("EST", r.code)} value={r.budget}>{money2(r.budget)}</Drill>
                </td>
                <td className="r"><Delta value={rem}>{money2(rem)}</Delta></td>
                <td><PctBar p={r.budget ? r.spend / r.budget : null} /></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={byType ? 3 : 2}>Total</td>
            {byType && (
              <>
                <td className="num r">{money2(tSpend / days)}</td>
                <td className="num r">{money2((tSpend / days) * 7)}</td>
                <td className="num r">{money2((tSpend / days) * 30)}</td>
              </>
            )}
            <td className="num r"><Drill title="Total spend to date — all" subtitle={sub} request={req("JC")} value={tSpend}>{money2(tSpend)}</Drill></td>
            <td className="num r"><Drill title="Budget (EST) — all" subtitle={sub} request={req("EST")} value={tBudget}>{money2(tBudget)}</Drill></td>
            <td className="r"><Delta value={tBudget - tSpend}>{money2(tBudget - tSpend)}</Delta></td>
            <td><PctBar p={tBudget ? tSpend / tBudget : null} /></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function PctBar({ p }: { p: number | null }) {
  if (p == null) return <span className="text-sub">—</span>;
  const w = Math.min(100, Math.max(0, p * 100));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
        <div className={p > 1 ? "h-full bg-bad" : p > 0.9 ? "h-full bg-fc" : "h-full bg-brand"} style={{ width: `${w}%` }} />
      </div>
      <span className="num text-[12px] text-sub">{pct(p)}</span>
    </div>
  );
}

/* ---------------- Invoicing ---------------- */

function InvoiceTable({
  rows,
  asOf,
}: {
  rows: { invoiceNum: string; invoiceDate: ISODate | null; receivedDate: ISODate | null; amount: number; outstanding: number; received: number }[];
  asOf: ISODate;
}) {
  if (rows.length === 0) return <Empty>No invoices for this job as of {fmtShort(asOf)}.</Empty>;
  const t = rows.reduce(
    (a, r) => ({ amount: a.amount + r.amount, outstanding: a.outstanding + r.outstanding, received: a.received + r.received }),
    { amount: 0, outstanding: 0, received: 0 },
  );
  const all = { kind: "ar" as const };
  const sub = `Invoices dated on or before ${fmtShort(asOf)}`;
  return (
    <div className="max-h-[420px] overflow-auto">
      <table className="dtable">
        <thead>
          <tr>
            <th>Invoice #</th>
            <th>Invoice Date</th>
            <th>Received Date</th>
            <th>Invoice Amount</th>
            <th>Outstanding Amount</th>
            <th>Received Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const req = { kind: "ar" as const, invoiceNum: r.invoiceNum, invoiceDate: r.invoiceDate };
            const s2 = `Invoiced ${fmtShort(r.invoiceDate)}`;
            return (
              <tr key={`${r.invoiceNum}|${r.invoiceDate}`}>
                <td className="c font-semibold">{r.invoiceNum}</td>
                <td className="c">{fmtShort(r.invoiceDate)}</td>
                <td className="c">{r.receivedDate ? fmtShort(r.receivedDate) : <span className="font-medium text-fc">Open</span>}</td>
                <td className="num r"><Drill title={`Invoice ${r.invoiceNum}`} subtitle={s2} request={req} value={r.amount}>{money2(r.amount)}</Drill></td>
                <td className={`num r ${r.outstanding > 0 ? "font-semibold text-fc" : ""}`}>
                  <Drill title={`Invoice ${r.invoiceNum} — outstanding`} subtitle={s2} request={req} value={r.outstanding} valueColumn="outstanding">{money2(r.outstanding)}</Drill>
                </td>
                <td className="num r"><Drill title={`Invoice ${r.invoiceNum} — received`} subtitle={s2} request={req} value={r.received} valueColumn="rcvd_amt">{money2(r.received)}</Drill></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>Total</td>
            <td className="num r"><Drill title="Invoiced — all invoices" subtitle={sub} request={all} value={t.amount}>{money2(t.amount)}</Drill></td>
            <td className="num r"><Drill title="Outstanding — all invoices" subtitle={sub} request={all} value={t.outstanding} valueColumn="outstanding">{money2(t.outstanding)}</Drill></td>
            <td className="num r"><Drill title="Received — all invoices" subtitle={sub} request={all} value={t.received} valueColumn="rcvd_amt">{money2(t.received)}</Drill></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ---------------- PO & SC (grouped by cost type) ---------------- */

function CommitmentSummary({ rows, asOf }: { rows: CommitmentRow[]; asOf: ISODate }) {
  const groups = useMemo(() => {
    const m = new Map<string, CommitmentRow[]>();
    for (const r of rows) {
      const k = r.costType ?? "—";
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [rows]);
  if (rows.length === 0) return <Empty>No purchase orders or subcontracts on this job.</Empty>;
  const remQty = (r: CommitmentRow) => r.qtyOrdered - r.qtyReceived;
  const remAmt = (r: CommitmentRow) => r.amtOrdered - r.amtReceived;
  const sum = (rs: CommitmentRow[], f: (r: CommitmentRow) => number) => rs.reduce((s, r) => s + f(r), 0);
  const sub = `AP distributions on or before ${fmtShort(asOf)}`;
  return (
    <div className="max-h-[520px] overflow-auto">
      <table className="dtable">
        <thead>
          <tr>
            <th>Cost Type Cd</th>
            <th>Po Num</th>
            <th>Line Num</th>
            <th>Vendor</th>
            <th>Spent to Date</th>
            <th>Remaining Commitments</th>
            <th>Remaining $</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(([ct, rs]) => (
            <Fragment key={ct}>
              <tr className="group">
                <td colSpan={4}>
                  {ct} <span className="font-normal text-sub">{rs[0]?.costTypeDescr ?? ""}</span>
                </td>
                <td className="num r">{money2(sum(rs, (r) => r.amtReceived))}</td>
                <td className="num r">{qty(sum(rs, remQty))}</td>
                <td className="num r">{money2(sum(rs, remAmt))}</td>
              </tr>
              {rs.map((r) => (
                <tr key={`${r.doc}|${r.poNum}|${r.lineNum}`}>
                  <td />
                  <td className="c">{r.poNum}</td>
                  <td className="c">{r.lineNum}</td>
                  <td className="max-w-[240px] truncate" title={r.vendorName ?? ""}>{r.vendorName ?? r.vendorId ?? "—"}</td>
                  <td className="num r">
                    <Drill title={`Spent to date — ${r.doc} ${r.poNum} line ${r.lineNum}`} subtitle={sub} request={{ kind: "ap", doc: r.doc, num: r.poNum, line: r.lineNum }} value={r.amtReceived}>
                      {money2(r.amtReceived)}
                    </Drill>
                  </td>
                  <td className="num r">{qty(remQty(r))}</td>
                  <td className="num r">{money2(remAmt(r))}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>Total</td>
            <td className="num r">{money2(sum(rows, (r) => r.amtReceived))}</td>
            <td className="num r">{qty(sum(rows, remQty))}</td>
            <td className="num r">{money2(sum(rows, remAmt))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
