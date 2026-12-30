import { AuthCard } from "@/components/newsroom/AuthCard";
import { MfaVerify } from "@/components/newsroom/MfaSetup";
import { requireSignedIn } from "@/lib/auth";
import { signOut } from "../../actions";

export const dynamic = "force-dynamic";

export default async function Verify() {
  await requireSignedIn();
  return (
    <AuthCard title="Verify it's you">
      <MfaVerify />
      <form action={signOut} className="mt-6 text-center"><button className="text-xs text-gray-500 underline">Sign out</button></form>
    </AuthCard>
  );
}
