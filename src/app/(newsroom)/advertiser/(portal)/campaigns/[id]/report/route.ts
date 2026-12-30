import { requireAdvertiser } from "@/lib/advertiser";
import { campaignReport } from "@/lib/ad-report";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireAdvertiser();
  return campaignReport(db, id);
}
