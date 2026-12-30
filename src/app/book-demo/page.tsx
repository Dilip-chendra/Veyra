import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/layout/Footer";
import { BusinessEnquiryForm } from "@/components/contact/BusinessEnquiryForm";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Talk to Our Team — Veyrai Studio" },
  description:
    "Tell us about your organisation and what you want to achieve. Our team will help you plan your own branded AI interview and assessment platform.",
  alternates: { canonical: "https://veyrai.world/book-demo" },
};

export default function BookDemoPage() {
  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Veyrai", path: "/" },
    { name: "Veyrai Studio", path: "/white-label" },
    { name: "Request Demo", path: "/book-demo" },
  ]);
  return (
    <main className="veyra-grain relative flex flex-col w-full min-h-screen overflow-x-hidden bg-[#06070d] text-white">
      <JsonLd data={breadcrumbs} />
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(99,102,241,0.12), transparent 45%), radial-gradient(circle at 80% 75%, rgba(255,229,127,0.06), transparent 40%)",
        }}
      />

      <section className="relative z-10 pt-32 sm:pt-40 pb-28 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-8">
            <div className="space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-amber-300">
                TALK TO OUR TEAM
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black uppercase tracking-[-0.035em] leading-[0.94] text-white">
                LET&apos;S BUILD{" "}
                <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                  YOUR PLATFORM.
                </span>
              </h1>
              <p className="text-base text-slate-300 font-light leading-relaxed max-w-md">
                Tell us a little about your organisation and what you want to achieve. Our team will help you find the right solution.
              </p>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10 text-sm">
              <div className="py-4 space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                  SIMPLE CONVERSATION
                </div>
                <div className="text-slate-200 font-light">
                  No technical knowledge required. Share your goals and our team will guide you through your options.
                </div>
              </div>
              <div className="py-4 space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                  SEE YOUR BRAND FIRST
                </div>
                <div className="text-slate-200">
                  Want to test your logo and colours first?{" "}
                  <Link href="/white-label/demo" className="font-serif italic text-amber-200 hover:text-white underline underline-offset-4">
                    Open Brand Studio →
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <Suspense
              fallback={
                <div className="h-[460px] border-t border-white/10 animate-pulse py-10 text-xs font-mono text-slate-500">
                  Loading form...
                </div>
              }
            >
              <BusinessEnquiryForm />
            </Suspense>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
