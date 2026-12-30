import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { InteractiveBrandingStudio } from "@/components/whitelabel/InteractiveBrandingStudio";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Brand Studio — See Your Brand Come to Life",
  description:
    "Add your organisation's name, upload your logo and choose your colours to preview how your own AI interview platform could look.",
  alternates: { canonical: "https://veyrai.world/white-label/demo" },
};

export default function WhiteLabelDemoPage() {
  return (
    <main className="veyra-grain relative flex flex-col w-full min-h-screen overflow-x-hidden bg-[#06070d] text-white">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Veyrai Studio", path: "/white-label" },
          { name: "Brand Studio", path: "/white-label/demo" },
        ])}
      />
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle at 80% 12%, rgba(99,102,241,0.12), transparent 42%), radial-gradient(circle at 15% 65%, rgba(255,229,127,0.05), transparent 38%)",
        }}
      />

      <section className="relative z-10 pt-28 sm:pt-36 pb-12 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto space-y-6">
          <Link
            href="/white-label"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back To Veyrai Studio</span>
          </Link>

          <div className="space-y-4 max-w-4xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-amber-300">
              VEYRAI BRAND STUDIO
            </div>
            <h1 className="text-4xl sm:text-6xl font-black uppercase tracking-[-0.035em] leading-[0.94] text-white">
              SEE YOUR BRAND{" "}
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                COME TO LIFE.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed max-w-2xl">
              Add your organisation&apos;s name, upload your logo and choose your colours. See how your own AI platform could look before taking the next step.
            </p>
          </div>
        </div>
      </section>

      <section className="relative z-10 pb-24 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto">
          <InteractiveBrandingStudio />
        </div>
      </section>

      <Footer />
    </main>
  );
}
