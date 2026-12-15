"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";

export default function InterviewReplayPage() {
  const params = useParams();
  const router = useRouter();
  const id =
    (params?.id as string) ||
    (typeof window !== "undefined"
      ? window.location.pathname.match(/^\/interviews\/([^/]+)\/replay/)?.[1] || ""
      : "");

  useEffect(() => {
    if (id) {
      router.replace(`/interviews/${id}/report`);
    }
  }, [id, router]);

  return (
    <div className="flex-1 flex items-center justify-center p-12">
      <div className="flex items-center gap-2 text-indigo-400 text-xs font-semibold">
        <Sparkles className="w-4 h-4 animate-spin" /> Redirecting to Scorecard...
      </div>
    </div>
  );
}
