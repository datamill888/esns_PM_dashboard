/**
 * Where the app reads Incorta data: business views in the ES Prod business
 * schema Catalog_Project_Controls (folder Penta_Job_Cost), queried through the
 * SQL Interface as the signed-in user. Each view is a one-to-one, described
 * view over a Penta physical table, with the physical column names kept.
 *
 *   Penta_Job_Cost_Lines     ← Penta_Projects.Job_Cost_Stacked_1A (~568M rows; always filter Job_Id)
 *   Penta_Job                ← Penta.JOB
 *   Penta_Employee           ← Penta.EMPLOYEE (names only)
 *   Penta_Vendor             ← Penta.VENDOR
 *   Penta_Cost_Type          ← Penta.COST_TYPE
 *   Penta_Job_Cost_Code      ← Penta_Projects.PM_Cost_Code
 *   Penta_AR_Invoice_Lines   ← Penta.AR_BH_BASE
 *   Penta_PO_Header / Lines  ← Penta_Projects.PO_MSTR / PO_DTL
 *   Penta_PO_Price_History   ← Penta_Projects.BI40_PO_PRC_HIST
 *   Penta_SC_Price_History   ← Penta_Projects.BI40_SC_PRC_HIST
 *   Penta_AP_Lines           ← Penta_Projects.AP_PH_BASE
 *   Penta_Job_Budget_Weekly  ← Penta_Projects.Job_Budget_Explode
 *
 * Job contract status is not on Penta.JOB; it comes from the existing
 * Penta_Business.Job business view.
 */
const v = (name: string) => `"Catalog_Project_Controls"."${name}"`;

export const T = {
  costLines: v("Penta_Job_Cost_Lines"),
  job: v("Penta_Job"),
  employee: v("Penta_Employee"),
  vendor: v("Penta_Vendor"),
  costType: v("Penta_Cost_Type"),
  jobCostCode: v("Penta_Job_Cost_Code"),
  arLines: v("Penta_AR_Invoice_Lines"),
  poHeader: v("Penta_PO_Header"),
  poLines: v("Penta_PO_Lines"),
  poHistory: v("Penta_PO_Price_History"),
  scHistory: v("Penta_SC_Price_History"),
  apLines: v("Penta_AP_Lines"),
  budgetWeekly: v("Penta_Job_Budget_Weekly"),
  /** Existing business view; used only for CONTRACT_STATUS. */
  businessJob: `"Penta_Business"."Job"`,
} as const;
