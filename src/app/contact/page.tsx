import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, Mail, MessageSquare, Building2, Shield, ArrowRight } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { ContactForm } from "@/components/contact/ContactForm";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Contact & Support — Candidate & Team Assistance",
  description:
    "Contact Veyrai: candidate technical support, enterprise hiring inquiries, feedback, and platform partnerships.",
  alternates: {
    canonical: "https://veyrai.world/contact",
  },
  openGraph: {
    title: "Contact & Support — Candidate & Team Assistance",
    description:
      "Contact Veyrai: candidate technical support, enterprise hiring inquiries, feedback, and platform partnerships.",
    url: "https://veyrai.world/contact",
    type: "website",
  },
};

export default function ContactPage() {
  const contactChannels = [
    {
      icon: MessageSquare,
      title: "Candidate Support & Feedback",
      email: "support@veyrai.world",
      desc: "For questions about practice sessions, account access, voice configuration, or reporting an issue.",
    },
    {
      icon: Building2,
      title: "Enterprise & Hiring Teams",
      email: "partners@veyrai.world",
      desc: "Inquire about custom rubrics, multi-tenant candidate screening pipelines, and employer portal trials.",
    },
    {
      icon: Mail,
      title: "General Inquiries & Media",
      email: "contact@veyrai.world",
      desc: "For general questions, press inquiries, research collaborations, or technology partnerships.",
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-32 pb-20 space-y-16">
        
        {/* Header */}
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Connect With Our Team</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight text-white">
            Contact Veyrai
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Have questions about our autonomous AI human interviewer platform? 
            Whether you are an individual engineer preparing for interviews or an engineering organization seeking reliable evaluation, we are here to help.
          </p>
        </div>

        {/* Contact Channels Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {contactChannels.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h2 className="text-xl font-bold text-white">{item.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <div className="pt-2">
                  <a
                    href={`mailto:${item.email}`}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
                  >
                    <span>{item.email}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Priority Direct Contact Form */}
        <ContactForm />

        {/* Organization Information */}
        <div className="p-8 sm:p-10 rounded-3xl bg-white/[0.02] border border-white/10 space-y-4">
          <h2 className="text-lg font-bold text-white">Veyrai Headquarters &amp; Operations</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-400 leading-relaxed">
            <div>
              <p className="text-white font-medium">Veyrai Technologies Inc.</p>
              <p>Autonomous AI Human Interview Intelligence</p>
              <p>Canonical Domain: https://veyrai.world</p>
            </div>
            <div>
              <p className="text-white font-medium">Data Protection &amp; Security</p>
              <p>Strict Multi-Tenant Isolation</p>
              <p>Zero Public Model Training Policy</p>
            </div>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
