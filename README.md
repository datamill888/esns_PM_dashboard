# ESNS PM Dashboard

Incorta appkit app (TanStack Start stack) that replaces the Incorta dashboard
**"Detailed ESNS PM Dashboard New"** (ESNS Testing Dashboards › ESNS Project
Controls) and folds its embedded cost-input app (Tab 4) into the same app.

Branded for EnergySolutions Nuclear Services. One job selector and an
**As of** date (defaults to the most recent Sunday, as `$Past_Sunday` did)
drive four tabs:

| Tab | Replaces | Data |
| --- | --- | --- |
| **PM Dashboard** | the original "PM Dashboard" tab, block for block | Headline KPIs, then the original layout: Job details beside the Total Project Performance chart (weekly spend, cumulative spend, budget line); Weekly Performance; Total Project Performance by cost type; Cost Codes; Invoicing; PO & SC by cost type, PO and line |
| **PO & SC** | "PO & SC" tab | PO and subcontract lines: ordered, received/invoiced, remaining (qty and $), unit price, paid |
| **Invoicing** | "Invoicing" tab | AR invoices (accounts 115010/115031/115040): amount, received, outstanding, days open |
| **Cost Performance Tracker** | Tab 4 iframe (`incorta-prod-esnscostinput.layout-app.com`) | Editable 13-week Baseline / Forecast / EV grid by cost type (BL, BS, BT1, BM, BC), KPI tiles (CPI = EV ÷ Forecast, PF = EV ÷ Baseline), and read-only Penta actuals for comparison |

Brand assets (from the ESNS logo) are in `public/brand/`; colours and table
styles are in `src/app.css`.

## Drill-through

Any figure with a dotted underline can be clicked. It opens a panel listing
the source transactions, with a line count, a total, a filter, sortable
columns, and a CSV download. The panel uses the same filters as the query
that produced the figure, so its total should match it, and the panel says
whether it does.

| Clicked value | Transactions shown |
| --- | --- |
| Budget / spend by cost type or cost code, KPI tiles, Weekly Performance cells | `Penta_Job_Cost_Lines` (EST or JC), with employee and vendor names |
| A week on the Total Project Performance chart, tracker "Actual" cells | JC lines for that week (tracker cells include rolled-up burden codes) |
| PO & SC: Amt Ordered | Price history and change orders (`Penta_PO_Price_History` / `Penta_SC_Price_History`) |
| PO & SC: Amt Rcvd/Invcd, Paid | AP distributions (`Penta_AP_Lines`) for the line |
| Invoicing: amounts and KPI tiles | AR distributions (`Penta_AR_Invoice_Lines`) for the invoice, or all invoices |

The panel shows up to 2,000 lines. The count and totals cover every matching
line. Lines with zero amount, hours and units are excluded, as in the
original dashboard. Queries are in `src/server/drill.server.ts`.

**Known limitation:** `Job_Cost_Stacked_1A` has about 568M rows, and the
SQL Interface loads whole columns into memory. On a cache miss while memory
is short, it refuses the query ("too large to load"). The app shows a plain
message and a **Try again** button. A job-scoped or narrower table in Incorta
would remove this.

## Data sources (ES Prod)

All Incorta reads go through the SQL Interface (Osaka) **as the signed-in
user**, so Incorta row security applies, and they read **business views in
`Catalog_Project_Controls`** (folder `Penta_Job_Cost`). Each view is a
described, one-to-one view over a Penta physical table, with the physical
column names kept. Incorta is read-only from the app.

| Business view | Physical source | Used for |
| --- | --- | --- |
| `Penta_Job_Cost_Lines` | `Penta_Projects.Job_Cost_Stacked_1A` | Budget (EST) and actual (JC) lines: everything on the PM Dashboard, tracker actuals, cost drill-through. ~568M rows, so every query filters `Job_Id`. Replaces `Penta_Business.Project_Labor`, which can't be queried over SQL. |
| `Penta_Job` | `Penta.JOB` | Job list and header. Contract status comes from `Penta_Business.Job` (it isn't on `Penta.JOB`). |
| `Penta_Employee`, `Penta_Vendor`, `Penta_Cost_Type`, `Penta_Job_Cost_Code` | `Penta.EMPLOYEE`, `Penta.VENDOR`, `Penta.COST_TYPE`, `Penta_Projects.PM_Cost_Code` | Names and descriptions (PM and Executive names, vendors, cost types, cost codes) |
| `Penta_AR_Invoice_Lines` | `Penta.AR_BH_BASE` | Invoicing (`DR_ACCT_NUM IN (115010,115031,115040)`) |
| `Penta_PO_Header`, `Penta_PO_Lines` | `PO_MSTR`, `PO_DTL` | PO & SC lines |
| `Penta_PO_Price_History`, `Penta_SC_Price_History` | `BI40_PO_PRC_HIST`, `BI40_SC_PRC_HIST` | Ordered amounts and change orders (PO history matched on PO number + line) |
| `Penta_AP_Lines` | `AP_PH_BASE` | Received / invoiced and paid |
| `Penta_Job_Budget_Weekly` | `Job_Budget_Explode` | Budget line on the Total Project Performance chart (never summed across weeks) |

View names are in `src/server/catalog.ts`; SQL is in
`src/server/queries.server.ts` and `src/server/drill.server.ts`.

### Tracker storage

ES Prod has no write-back table for weekly Baseline/Forecast/EV. The tracker
stores its inputs in the app's own platform Postgres (`db/schema.ts` →
`cost_tracker_entries`, one row per job × cost type × series × week ending, with
`updated_by` and `updated_at`). A save is rejected unless the user can see the
job under their own Incorta row security.

When the tracker compares inputs with Penta actuals, burden and variant codes
roll up into their parent row: BLB→BL, BSB→BS, BT2/BT3→BT1, BC1–4→BC
(`src/server/costTypes.ts`).

## Layout

```
db/schema.ts                  app-owned tables (Drizzle) + db/snapshot.json
src/server.ts                 auth-gate entry        (LOCKED — platform file)
src/server/auth.ts            Incorta session helper (LOCKED — platform file)
run.sh                                               (LOCKED — platform file)
src/server/incorta.ts         SQL Interface helper (template)
src/server/queries.server.ts  all Incorta SQL
src/lib/api/pm.functions.ts   server functions called by the UI
src/server/tracker.server.ts  tracker persistence
src/server/demo.server.ts     sample data when there is no Incorta SQL endpoint
src/routes/index.tsx          header, job picker, tabs
src/components/*              tab views and the tracker grid
src/app.css                   app styles (on top of @incorta/ui)
```

Client code must not import from `src/server/**` (the build fails if it does),
so server functions live in `src/lib/api/`.

## Checks

```bash
bun install
bun run typecheck && bun test test && bun run build
```

## Incorta appkit

| Env | App id |
| --- | --- |
| ES Prod: `https://energysolutions-prod.cloud4.incorta.com/incorta` | `ugkao82s5pjasgr5` (see `.appkit-target`) |

After changing `db/schema.ts`, regenerate `db/snapshot.json` (appkit-push
`snapshot.sh`) and commit both. A push makes a preview version; publishing
creates the production tables and makes the app live.
