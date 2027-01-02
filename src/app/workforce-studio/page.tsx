import React from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { resolveVeyraiModuleFlags } from "@/lib/config/moduleFlags";
import { WorkforceStudioWorkspace } from "@/components/workforce/WorkforceStudioWorkspace";

export const dynamic = "force-dynamic";

export default async function WorkforceStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ scenarioId?: string; role?: string; interviewId?: string }>;
}) {
  const session = await getSession();
  const sp = await searchParams;
  if (!session) {
    redirect("/login?callbackUrl=/workforce-studio");
  }

  const flags = resolveVeyraiModuleFlags(process.env as Record<string, string | undefined>);
  if (!flags.aiWorkforceStudio) {
    return (
      <div className="min-h-screen bg-[#06070d] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md w-full p-6 rounded-2xl bg-[#080C18] border border-[#1E293B] text-center space-y-2">
          <h1 className="text-lg font-bold text-white">Veyrai AI Workforce Studio</h1>
          <p className="text-xs text-slate-400">
            This module is currently disabled by feature flag on this environment. Contact your administrator or enable <code className="text-[#B4A8FF]">aiWorkforceStudio</code> on staging.
          </p>
        </div>
      </div>
    );
  }

  return (
    <WorkforceStudioWorkspace
      interviewId={sp.interviewId || null}
      initialScenarioId={sp.scenarioId || null}
      initialRole={sp.role || null}
    />
  );
}
