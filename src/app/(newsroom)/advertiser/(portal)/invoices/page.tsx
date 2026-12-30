import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireAdvertiser } from "@/lib/advertiser";
import { DOC_STATUS, DOC_TYPES, label, rupees, ist } from "@/lib/commerce";

export default async function AdvInvoices() {
  const { db, accountId } = await requireAdvertiser();
  const { data } = await db.from("invoices").select("id,number,doc_type,status,issue_date,due_date,total_paise,paid_paise").eq("account_id", accountId).order("issue_date", { ascending: false });
  return (
    <>
      <PageTitle>Quotations & invoices</PageTitle>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm"><thead className="bg-soft text-left text-xs uppercase"><tr><th className="p-3">Number</th><th className="p-3">Date</th><th className="p-3 text-end">Total</th><th className="p-3 text-end">Due</th><th className="p-3">Status</th></tr></thead>
          <tbody className="divide-y">{(data ?? []).map((d) => (
            <tr key={d.id}><td className="p-3"><Link href={`/advertiser/invoices/${d.id}`} className="font-mono font-bold hover:text-red">{d.number}</Link><p className="text-xs text-gray-500">{label(DOC_TYPES, d.doc_type)}</p></td>
              <td className="p-3">{ist(d.issue_date)}</td><td className="p-3 text-end">{rupees(d.total_paise)}</td><td className="p-3 text-end">{d.doc_type === "quotation" ? "—" : rupees(d.total_paise - d.paid_paise)}</td>
              <td className="p-3"><span className={`rounded px-2 py-0.5 text-xs font-bold ${DOC_STATUS[d.status]}`}>{d.status.replace("_", " ")}</span></td></tr>))}</tbody></table>
        {!data?.length && <p className="p-8 text-center text-gray-500">No documents yet. Request a quotation from any campaign.</p>}
      </div>
    </>
  );
}
