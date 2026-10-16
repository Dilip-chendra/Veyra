/**
 * Veyrai — Approved Canonical Contact Configuration
 *
 * ONLY these two email addresses are authorized across the entire platform:
 * 1. Primary: founder@veyrai.world
 * 2. Secondary: dilip.madagari@gmail.com
 *
 * All previous deprecated addresses have been permanently decommissioned.
 */

export const CONTACT_CONFIG = {
  primaryEmail: "founder@veyrai.world",
  secondaryEmail: "dilip.madagari@gmail.com",
  authorizedEmails: ["founder@veyrai.world", "dilip.madagari@gmail.com"] as const,
  channels: [
    {
      id: "primary",
      title: "Founder & Leadership",
      email: "founder@veyrai.world",
      role: "Primary Company Contact",
      desc: "Direct contact with company leadership for strategic partnerships, executive discussions, enterprise screening solutions, and critical escalations.",
      mailto: "mailto:founder@veyrai.world",
    },
    {
      id: "secondary",
      title: "Direct Support & Operations",
      email: "dilip.madagari@gmail.com",
      role: "Secondary Contact",
      desc: "Direct secondary contact for platform operations, urgent candidate assistance, technical troubleshooting, and hiring process inquiries.",
      mailto: "mailto:dilip.madagari@gmail.com",
    },
  ],
} as const;
