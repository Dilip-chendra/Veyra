import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, Mail, MessageSquare, Building2, Shield, ArrowRight } from "lucide-react";
import { Footer } from "@/components/layout/Footer";
import { ContactForm } from "@/components/contact/ContactForm";
import { CONTACT_CONFIG } from "@/lib/config/contactConfig";
import { JsonLd } from "@/components/seo/JsonLd";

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
  const contactSchema = {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    name: "Contact Veyrai",
    description:
      "Direct communication channels for candidate assistance, platform questions, and corporate partnerships.",
    url: "https://veyrai.world/contact",
    mainEntity: {
      "@type": "Organization",
      name: "Veyrai",
      url: "https://veyrai.world",
      contactPoint: [
        {
          "@type": "ContactPoint",
          contactType: "Customer Support & Leadership",
          email: CONTACT_CONFIG.primaryEmail,
          telephone: "+91-7075464029",
          url: "https://veyrai.world/contact",
          availableLanguage: ["English"]
        }
      ]
    }
  };

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://veyrai.world",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Contact Support",
        item: "https://veyrai.world/contact",
      },
    ],
  };
  const contactChannels = [
    {
      icon: Mail,
      badge: "Primary Company Contact",
      badgeColor: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
      title: "Founder & Leadership",
      email: CONTACT_CONFIG.primaryEmail,
      desc: "Direct channel with company leadership for strategic partnerships, executive discussions, enterprise screening solutions, and critical escalations.",
      mailto: `mailto:${CONTACT_CONFIG.primaryEmail}`,
    },
    {
      icon: MessageSquare,
      badge: "Secondary Contact",
      badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      title: "Direct Support & Operations",
      email: CONTACT_CONFIG.secondaryEmail,
      desc: "Direct secondary contact for platform operations, urgent candidate assistance, technical troubleshooting, and hiring process inquiries.",
      mailto: `mailto:${CONTACT_CONFIG.secondaryEmail}`,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#06070d] text-white">
      <JsonLd data={[contactSchema, breadcrumbsSchema]} />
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
            Whether you are an individual engineer preparing for interviews, an applicant needing assistance, or an engineering organization seeking reliable evaluation, our leadership team is directly available.
          </p>
        </div>

        {/* Contact Channels Grid (Two Approved Channels) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {contactChannels.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="p-8 rounded-3xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/30 transition-all flex flex-col justify-between space-y-5"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className={`text-[11px] font-mono px-2.5 py-1 rounded-full border ${item.badgeColor}`}>
                      {item.badge}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white">{item.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <div className="pt-2 border-t border-white/5">
                  <a
                    href={item.mailto}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
                  >
                    <span className="font-mono">{item.email}</span>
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
              <p className="pt-2">Primary: <a href={`mailto:${CONTACT_CONFIG.primaryEmail}`} className="text-indigo-400 hover:underline">{CONTACT_CONFIG.primaryEmail}</a></p>
              <p>Secondary: <a href={`mailto:${CONTACT_CONFIG.secondaryEmail}`} className="text-indigo-400 hover:underline">{CONTACT_CONFIG.secondaryEmail}</a></p>
            </div>
            <div>
              <p className="text-white font-medium">Data Protection &amp; Security</p>
              <p>Strict Multi-Tenant Isolation</p>
              <p>Zero Public Model Training Policy</p>
              <p className="pt-2 text-slate-500">All submissions securely logged with audit trails.</p>
            </div>
          </div>
        </div>

      </main>
      <Footer />
    </div>
  );
}
