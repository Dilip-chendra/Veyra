import type { Metadata } from "next";
import { YourStudioExperience } from "@/components/studio/YourStudioExperience";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai Studio — Your Brand. Your Own AI Platform.",
  description:
    "Launch your own AI-powered interview, coding assessment, and hiring platform with your company name, logo and colours — powered by Veyrai.",
  alternates: { canonical: "https://veyrai.world/white-label" },
};

export default function WhiteLabelPage() {
  return <YourStudioExperience />;
}
