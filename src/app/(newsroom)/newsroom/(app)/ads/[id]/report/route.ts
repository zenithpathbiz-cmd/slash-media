import { requireNewsroom } from "@/lib/auth";
import { campaignReport } from "@/lib/ad-report";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireNewsroom("ads.manage");
  return campaignReport(db, id);
}
