import { requireNewsroom } from "@/lib/auth";
import { csv, label, DOC_TYPES, EXPENSE_CATEGORIES, PAY_IN_METHODS, REVENUE_SOURCES } from "@/lib/commerce";

const r = (p: number) => (Number(p) / 100).toFixed(2);

export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const { db } = await requireNewsroom("finance.view");
  let rows: (string | number | null)[][] = [];
  if (kind === "invoices") {
    const { data } = await db.from("invoices").select("number,doc_type,status,issue_date,due_date,place_of_supply,revenue_source,subtotal_paise,cgst_paise,sgst_paise,igst_paise,total_paise,paid_paise,account:crm_accounts(name,gstin)").order("issue_date");
    rows = [["Number", "Type", "Status", "Date", "Due", "Client", "Client GSTIN", "Place of supply", "Revenue source", "Taxable ₹", "CGST ₹", "SGST ₹", "IGST ₹", "Total ₹", "Paid ₹", "Balance ₹"],
      ...(data ?? []).map((i) => { const a = i.account as unknown as { name: string; gstin: string | null } | null;
        return [i.number, label(DOC_TYPES, i.doc_type), i.status, i.issue_date, i.due_date, a?.name ?? "", a?.gstin ?? "", i.place_of_supply, label(REVENUE_SOURCES, i.revenue_source), r(i.subtotal_paise), r(i.cgst_paise), r(i.sgst_paise), r(i.igst_paise), r(i.total_paise), r(i.paid_paise), r(i.total_paise - i.paid_paise)]; })];
  } else if (kind === "payments") {
    const { data } = await db.from("payments_received").select("receipt_number,received_on,amount_paise,method,reference,status,invoice:invoices(number,account:crm_accounts(name))").order("received_on");
    rows = [["Receipt", "Date", "Invoice", "Client", "Amount ₹", "Method", "Reference", "Status"],
      ...(data ?? []).map((p) => { const i = p.invoice as unknown as { number: string; account: { name: string } | null } | null;
        return [p.receipt_number, p.received_on, i?.number ?? "", i?.account?.name ?? "", r(p.amount_paise), label(PAY_IN_METHODS, p.method), p.reference, p.status]; })];
  } else if (kind === "expenses") {
    const { data } = await db.from("expenses").select("spent_on,category,vendor,description,amount_paise,gst_paise,payment_method,reference").order("spent_on");
    rows = [["Date", "Category", "Vendor", "Description", "Amount ₹", "GST ₹", "Total ₹", "Paid by", "Reference"],
      ...(data ?? []).map((e) => [e.spent_on, label(EXPENSE_CATEGORIES, e.category), e.vendor, e.description, r(e.amount_paise), r(e.gst_paise), r(e.amount_paise + e.gst_paise), e.payment_method, e.reference])];
  } else if (kind === "monthly") {
    const { data } = await db.rpc("finance_monthly", { p_months: 24 });
    rows = [["Month", "Received ₹", "Expenses ₹", "Reporter payouts ₹", "Net ₹", "Invoiced ₹"],
      ...((data ?? []) as { month: string; revenue_paise: number; expenses_paise: number; reporter_paise: number; invoiced_paise: number }[])
        .map((m) => [m.month.slice(0, 7), r(m.revenue_paise), r(m.expenses_paise), r(m.reporter_paise), r(m.revenue_paise - m.expenses_paise - m.reporter_paise), r(m.invoiced_paise)])];
  } else return new Response("Unknown export", { status: 404 });
  return new Response(csv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="slash-${kind}-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
