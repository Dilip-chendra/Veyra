import { redirect } from "next/navigation";

export default async function ShortReferralRedirect(props: { params: Promise<{ code: string }> }) {
  const { code } = await props.params;
  redirect(`/referral/${encodeURIComponent(code)}`);
}
