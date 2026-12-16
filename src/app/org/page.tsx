import React, { Suspense } from "react";
import type { Metadata } from "next";
import { OrganisationWorkspaceClient } from "@/components/org/OrganisationWorkspaceClient";

export const metadata: Metadata = {
  title: "Organisation Workspace | Veyrai",
  description: "Manage organisation members, invitations, approved branding, capabilities, and scoped interview reports on Veyrai.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

export default function OrganisationWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] bg-[#06070d] text-white flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#FFE57F] border-t-transparent animate-spin" />
        </div>
      }
    >
      <OrganisationWorkspaceClient />
    </Suspense>
  );
}
