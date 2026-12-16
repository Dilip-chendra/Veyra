import { z } from "zod";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { db } from "../../../lib/db.ts";
import { getSessionFromRequest } from "../../../lib/auth.ts";
import { CONTACT_CONFIG } from "../../../lib/config/contactConfig.ts";
import {
  isSchemaNotMigratedError,
  submitOrganizationRequest,
} from "../../../lib/services/organizationProvisioningService.ts";

export const runtime = "nodejs";

// Rate limit: 5 submissions per IP per 15 minutes
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

const contactSchema = z.object({
  name: z.string().trim().min(2, "Please provide your full name (minimum 2 characters)"),
  email: z.string().trim().email("Please provide a valid email address").toLowerCase(),
  category: z
    .enum([
      "INTERNSHIP_APPLICATION",
      "CANDIDATE_SUPPORT",
      "ENTERPRISE",
      "BUSINESS_DEMO",
      "WHITE_LABEL_ENQUIRY",
      "PARTNER_PROGRAM",
      "GENERAL",
    ])
    .default("GENERAL"),
  subject: z.string().trim().min(3, "Please enter a subject (minimum 3 characters)"),
  message: z.string().trim().min(10, "Please provide message details (minimum 10 characters)"),
  honeypot: z.string().max(120).optional(),
  metadata: z
    .object({
      organizationName: z.string().trim().max(120).optional(),
      organizationType: z.string().trim().max(80).optional(),
      country: z.string().trim().max(64).optional(),
      website: z.string().trim().max(200).optional(),
      estimatedUsers: z.string().trim().max(80).optional(),
      requiredProducts: z.array(z.string().trim().max(60)).max(10).optional(),
      whiteLabelInterest: z.boolean().optional(),
      studioSource: z.string().trim().max(64).optional(),
    })
    .optional(),
});

function generateTicketId(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `SUP-2026-${code}`;
}

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const userAgent = req.headers.get("user-agent") || "";
    const now = Date.now();

    // 1. Rate Limiting
    const rateData = rateLimitMap.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (now > rateData.resetAt) {
      rateData.count = 0;
      rateData.resetAt = now + 15 * 60 * 1000;
    }
    if (rateData.count >= 5) {
      return Response.json(
        { error: "Too many messages sent. Please wait a few minutes before submitting another request." },
        { status: 429 }
      );
    }
    rateData.count += 1;
    rateLimitMap.set(ip, rateData);

    // 2. Schema Validation
    const body = await req.json();
    const parseResult = contactSchema.safeParse(body);

    if (!parseResult.success) {
      const firstError = parseResult.error.errors[0]?.message || "Invalid contact payload";
      return Response.json({ error: firstError }, { status: 400 });
    }

    const { name, email, category, subject, message, honeypot, metadata } = parseResult.data;

    if (honeypot && honeypot.trim().length > 0) {
      return Response.json(
        {
          success: true,
          ticketId: "SUP-FILTERED",
          message: "Your enquiry has been received.",
        },
        { status: 200 }
      );
    }

    const ticketId = generateTicketId();
    const timestamp = new Date().toISOString();

    const record = {
      ticketId,
      timestamp,
      name,
      email,
      category,
      subject,
      message,
      metadata: metadata || null,
      ip,
      userAgent,
      status: "OPEN",
    };

    // 3. Persist to Local Secure Storage
    try {
      const dataDir = path.join(process.cwd(), ".data");
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const filePath = path.join(dataDir, "support-tickets.json");
      let tickets: any[] = [];
      if (fs.existsSync(filePath)) {
        try {
          tickets = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        } catch {}
      }
      tickets.push(record);
      fs.writeFileSync(filePath, JSON.stringify(tickets, null, 2), "utf-8");
      console.log(`[ContactAPI] Ticket ${ticketId} saved to local support queue.`);
    } catch (fsErr: any) {
      console.error("[ContactAPI] Failed to save support ticket to filesystem:", fsErr.message);
    }

    // 4. Persist to Database AuditEvent (if available)
    try {
      await db.auditEvent.create({
        data: {
          action: "SUPPORT_CONTACT_SUBMISSION",
          ipAddress: ip,
          userAgent,
          details: JSON.stringify({
            ticketId,
            name,
            email,
            category,
            subject,
            messageLength: message.length,
            metadata: metadata || undefined,
          }),
        },
      });
    } catch (dbErr: any) {
      console.warn("[ContactAPI] Non-fatal DB audit log warning:", dbErr.message);
    }

    // 4b. Enqueue OrganizationRequest when submitting commercial / studio onboarding enquiries
    let onboardingRequestId: string | null = null;
    if (
      category === "BUSINESS_DEMO" ||
      category === "WHITE_LABEL_ENQUIRY" ||
      category === "PARTNER_PROGRAM" ||
      category === "ENTERPRISE"
    ) {
      try {
        const session = await getSessionFromRequest(req as any).catch(() => null);
        const orgName = metadata?.organizationName?.trim() || `${name} Organisation`;
        const enqueued = await submitOrganizationRequest({
          applicantUserId: session?.userId ?? null,
          requesterName: name,
          requesterEmail: email,
          organizationName: orgName,
          organizationType: metadata?.organizationType ?? null,
          teamSize: metadata?.estimatedUsers ?? null,
          message,
          requestedFeatures: metadata?.whiteLabelInterest
            ? [
                "VOICE_INTERVIEWS",
                "LIVE_CODING",
                "SYSTEM_DESIGN",
                "SCORE_REPORTS",
                "CUSTOM_BRANDING",
              ]
            : undefined,
        });
        onboardingRequestId = enqueued.request.id;
      } catch (reqErr: any) {
        if (!isSchemaNotMigratedError(reqErr)) {
          console.warn("[ContactAPI] Non-fatal OrganizationRequest intake warning:", reqErr.message);
        }
      }
    }

    // 5. Transactional Email Notification via Resend (dispatches to both approved addresses)
    if (process.env.RESEND_API_KEY) {
      try {
        const fromAddress = process.env.EMAIL_FROM?.trim() || "Veyrai <notifications@veyrai.world>";
        const recipients = Array.from(
          new Set([
            process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() || CONTACT_CONFIG.primaryEmail,
            CONTACT_CONFIG.secondaryEmail,
          ])
        ).filter(Boolean);

        for (const recipient of recipients) {
          try {
            const res = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: fromAddress,
                to: [recipient],
                subject: `[Veyrai Support Ticket ${ticketId}] ${subject}`,
                text: [
                  "Support / Commercial Request Received:",
                  "",
                  `Ticket ID: ${ticketId}`,
                  `From: ${name} <${email}>`,
                  `Category: ${category}`,
                  `Subject: ${subject}`,
                  metadata?.organizationName ? `Organization: ${metadata.organizationName}` : "",
                  metadata?.organizationType ? `Organization Type: ${metadata.organizationType}` : "",
                  metadata?.country ? `Country: ${metadata.country}` : "",
                  metadata?.website ? `Website: ${metadata.website}` : "",
                  metadata?.estimatedUsers ? `Estimated Volume: ${metadata.estimatedUsers}` : "",
                  typeof metadata?.whiteLabelInterest === "boolean"
                    ? `White-Label Interest: ${metadata.whiteLabelInterest ? "Yes" : "No"}`
                    : "",
                  "",
                  "Message:",
                  message,
                  "",
                  `Timestamp: ${timestamp}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
              }),
            });

            if (res.ok) {
              const data = await res.json().catch(() => ({ id: "sent" }));
              console.log(`[ContactAPI] Email notification dispatched to ${recipient} (id: ${data.id})`);
            } else {
              const errText = await res.text();
              console.warn(`[ContactAPI] Resend dispatch to ${recipient} returned HTTP ${res.status}: ${errText}`);
            }
          } catch (dispErr: any) {
            console.warn(`[ContactAPI] Email dispatch exception for ${recipient}:`, dispErr.message);
          }
        }
      } catch (emailErr: any) {
        console.warn("[ContactAPI] Email notification outer warning:", emailErr.message);
      }
    }

    return Response.json({
      success: true,
      ticketId,
      onboardingRequestId,
      message: `Your message has been received and logged under ticket reference ${ticketId}. Our engineering & support team will review it promptly.`,
    });
  } catch (err: any) {
    console.error("[ContactAPI] Error handling contact form:", err);
    return Response.json(
      { error: "Unable to send your message right now. Please try again shortly." },
      { status: 500 }
    );
  }
}
