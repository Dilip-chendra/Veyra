import crypto from "crypto";
import { db } from "../db.ts";

export interface CampaignRecipient {
  userId: string;
  email: string;
  name: string | null;
  firstName: string;
  role: string;
}

export interface ExcludedRecipient {
  userId: string;
  email: string;
  reason: "ADMIN_ROLE" | "TEST_DOMAIN" | "UNSUBSCRIBED" | "INVALID_EMAIL";
}

export interface RecipientAuditResult {
  totalRegistered: number;
  eligibleCount: number;
  excludedCount: number;
  breakdown: {
    testDomainsCount: number;
    adminsCount: number;
    unsubscribedCount: number;
    invalidEmailCount: number;
  };
  eligibleRecipients: CampaignRecipient[];
  excludedRecipients: ExcludedRecipient[];
}

export interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  status?: number;
}

export class EmailCampaignService {
  public static readonly CAMPAIGN_KEY = "veyrai_november_2026_member_announcement";
  public static readonly CAMPAIGN_TITLE = "November 2026 Member Announcement: Refer & Earn + Jobs Portal + Partnerships";
  public static readonly CAMPAIGN_SUBJECT = "🎁 Free AI Interview Credits + New Jobs & Internship Opportunities on Veyrai!";
  public static readonly CAMPAIGN_PREVIEW_TEXT = "Invite friends, earn free AI interview credits and discover your next career opportunity.";

  private static readonly TEST_DOMAINS = ["veyra-test.com", "veyraai.xyz", "testdomain.xyz", "veyrai.world"];

  /**
   * Generates a tamper-proof HMAC unsubscribe token for an email address.
   */
  public static generateUnsubscribeToken(email: string): string {
    const secret = process.env.SESSION_SECRET || process.env.NEXTAUTH_SECRET || "veyrai-campaign-secret-2026";
    return crypto
      .createHmac("sha256", secret)
      .update(email.toLowerCase().trim())
      .digest("hex");
  }

  /**
   * Verifies an unsubscribe token against an email address.
   */
  public static verifyUnsubscribeToken(email: string, token: string): boolean {
    const expected = this.generateUnsubscribeToken(email);
    if (!token || token.length !== expected.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
    } catch {
      return false;
    }
  }

  /**
   * Extracts a polite, natural first name from a full name or falls back to "there".
   */
  public static extractFirstName(fullName?: string | null): string {
    if (!fullName || typeof fullName !== "string") return "there";
    const cleaned = fullName.trim();
    if (!cleaned) return "there";
    const firstWord = cleaned.split(/\s+/)[0];
    if (!firstWord || firstWord.length < 2) return "there";
    // Capitalize first letter, lower remaining
    return firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
  }

  /**
   * Performs rigorous segmentation and deduplication on all registered users.
   */
  public static async auditRecipients(): Promise<RecipientAuditResult> {
    const users = await db.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
      orderBy: { createdAt: "asc" },
    });

    const unsubscribedRecords = await db.emailUnsubscribe.findMany({
      select: { email: true },
    });
    const unsubscribedSet = new Set(unsubscribedRecords.map((u) => u.email.toLowerCase().trim()));

    const seenEmails = new Set<string>();
    const eligibleRecipients: CampaignRecipient[] = [];
    const excludedRecipients: ExcludedRecipient[] = [];

    let testDomainsCount = 0;
    let adminsCount = 0;
    let unsubscribedCount = 0;
    let invalidEmailCount = 0;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    for (const user of users) {
      const normalizedEmail = (user.email || "").toLowerCase().trim();

      // Deduplication check
      if (seenEmails.has(normalizedEmail)) {
        continue;
      }
      seenEmails.add(normalizedEmail);

      // 1. Basic email validation
      if (!emailRegex.test(normalizedEmail)) {
        invalidEmailCount++;
        excludedRecipients.push({
          userId: user.id,
          email: normalizedEmail,
          reason: "INVALID_EMAIL",
        });
        continue;
      }

      // 2. Exclude test and synthetic domains
      const domain = normalizedEmail.split("@")[1] || "";
      if (this.TEST_DOMAINS.includes(domain)) {
        testDomainsCount++;
        excludedRecipients.push({
          userId: user.id,
          email: normalizedEmail,
          reason: "TEST_DOMAIN",
        });
        continue;
      }

      // 3. Exclude admin accounts from candidate campaign
      if (user.role === "ADMIN" || normalizedEmail === "dilip.madagari@gmail.com") {
        adminsCount++;
        excludedRecipients.push({
          userId: user.id,
          email: normalizedEmail,
          reason: "ADMIN_ROLE",
        });
        continue;
      }

      // 4. Exclude unsubscribed members
      if (unsubscribedSet.has(normalizedEmail)) {
        unsubscribedCount++;
        excludedRecipients.push({
          userId: user.id,
          email: normalizedEmail,
          reason: "UNSUBSCRIBED",
        });
        continue;
      }

      // Eligible member
      eligibleRecipients.push({
        userId: user.id,
        email: normalizedEmail,
        name: user.name,
        firstName: this.extractFirstName(user.name),
        role: user.role,
      });
    }

    return {
      totalRegistered: users.length,
      eligibleCount: eligibleRecipients.length,
      excludedCount: excludedRecipients.length,
      breakdown: {
        testDomainsCount,
        adminsCount,
        unsubscribedCount,
        invalidEmailCount,
      },
      eligibleRecipients,
      excludedRecipients,
    };
  }

  /**
   * Retrieves or initializes the campaign record in the database.
   */
  public static async getOrCreateCampaign() {
    let campaign = await db.emailCampaign.findUnique({
      where: { campaignKey: this.CAMPAIGN_KEY },
    });

    const audit = await this.auditRecipients();

    if (!campaign) {
      campaign = await db.emailCampaign.create({
        data: {
          campaignKey: this.CAMPAIGN_KEY,
          title: this.CAMPAIGN_TITLE,
          subject: this.CAMPAIGN_SUBJECT,
          status: "DRAFT",
          totalMembers: audit.totalRegistered,
          eligibleCount: audit.eligibleCount,
          suppressedCount: audit.excludedCount,
        },
      });
    } else {
      campaign = await db.emailCampaign.update({
        where: { id: campaign.id },
        data: {
          totalMembers: audit.totalRegistered,
          eligibleCount: audit.eligibleCount,
          suppressedCount: audit.excludedCount,
        },
      });
    }

    return { campaign, audit };
  }

  /**
   * Generates the personalized HTML email template.
   */
  public static renderHtml(params: {
    firstName: string;
    email: string;
    appUrl?: string;
    trackingEnabled?: boolean;
  }): string {
    const { firstName, email } = params;
    const appUrl = (params.appUrl || process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world").replace(/\/$/, "");
    const token = this.generateUnsubscribeToken(email);

    // Tracking or direct URLs
    const trackingEnabled = params.trackingEnabled !== false;
    const referUrl = trackingEnabled
      ? `${appUrl}/api/email/track?c=${encodeURIComponent(this.CAMPAIGN_KEY)}&target=referral&e=${encodeURIComponent(email)}`
      : `${appUrl}/refer-and-earn`;

    const jobsUrl = trackingEnabled
      ? `${appUrl}/api/email/track?c=${encodeURIComponent(this.CAMPAIGN_KEY)}&target=jobs&e=${encodeURIComponent(email)}`
      : `${appUrl}/jobs`;

    const partnerUrl = trackingEnabled
      ? `${appUrl}/api/email/track?c=${encodeURIComponent(this.CAMPAIGN_KEY)}&target=partner&e=${encodeURIComponent(email)}`
      : `mailto:founder@veyrai.world?subject=${encodeURIComponent("Veyrai Campus & Community Partnership Inquiry")}`;

    const unsubscribeUrl = `${appUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark light">
  <meta name="supported-color-schemes" content="dark light">
  <title>${this.CAMPAIGN_SUBJECT}</title>
  <style>
    /* Reset & Base */
    body {
      margin: 0;
      padding: 0;
      width: 100% !important;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      background-color: #06070d;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #e2e8f0;
    }
    table {
      border-spacing: 0;
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    td {
      padding: 0;
    }
    img {
      border: 0;
      height: auto;
      line-height: 100%;
      outline: none;
      text-decoration: none;
    }
    /* Responsive */
    @media screen and (max-width: 600px) {
      .email-container {
        width: 100% !important;
        padding: 16px 12px !important;
      }
      .content-card {
        padding: 24px 18px !important;
      }
      .cta-button {
        display: block !important;
        width: 100% !important;
        text-align: center !important;
        box-sizing: border-box !important;
      }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #06070d;">
  <!-- Preheader text (hidden in body, visible in inbox preview) -->
  <div style="display: none; max-height: 0px; overflow: hidden; font-size: 1px; line-height: 1px; color: #06070d; mso-hide: all;">
    ${this.CAMPAIGN_PREVIEW_TEXT} &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #06070d; min-height: 100vh;">
    <tr>
      <td align="center" style="padding: 32px 12px;">
        <!-- Email Container -->
        <table role="presentation" class="email-container" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; margin: 0 auto;">
          
          <!-- Brand Header -->
          <tr>
            <td align="center" style="padding-bottom: 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center">
                    <a href="${appUrl}" target="_blank" style="text-decoration: none; display: inline-block;">
                      <span style="font-size: 24px; font-weight: 800; letter-spacing: -0.03em; color: #ffffff;">VEYRAI<span style="color: #6366f1;">.AI</span></span>
                    </a>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 4px;">
                    <span style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; color: #818cf8;">Member Update &bull; November 2026</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Card -->
          <tr>
            <td>
              <table role="presentation" class="content-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: linear-gradient(180deg, #0d121f 0%, #080c14 100%); border: 1px solid #1e293b; border-radius: 20px; padding: 36px 32px; box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.7);">
                
                <!-- Greeting -->
                <tr>
                  <td style="font-size: 22px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em; padding-bottom: 12px;">
                    Hi ${firstName},
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 15px; line-height: 1.65; color: #94a3b8; padding-bottom: 28px;">
                    We are excited to share three major updates to the <strong style="color: #f1f5f9;">Veyrai ecosystem</strong> designed to accelerate your technical interview preparation, connect you directly with tech employers, and unlock complimentary practice interviews.
                  </td>
                </tr>

                <!-- DIVIDER -->
                <tr>
                  <td style="padding-bottom: 28px;">
                    <div style="height: 1px; background: #1e293b; width: 100%;"></div>
                  </td>
                </tr>

                <!-- SECTION 1: REFER & EARN -->
                <tr>
                  <td style="padding-bottom: 28px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: rgba(99, 102, 241, 0.05); border: 1px solid rgba(99, 102, 241, 0.25); border-radius: 14px; padding: 22px 20px;">
                      <tr>
                        <td>
                          <div style="display: inline-block; padding: 4px 10px; border-radius: 6px; background: rgba(99, 102, 241, 0.18); font-size: 11px; font-weight: 700; color: #a5b4fc; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px;">
                            🎁 Refer &amp; Earn
                          </div>
                          <h2 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em;">
                            Free AI Interview Credits for You &amp; Your Friends
                          </h2>
                          <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #cbd5e1;">
                            Invite your classmates and friends to practice technical interviews on Veyrai. When they sign up through your link, they receive a <strong>free AI mock interview</strong> — and you receive a <strong>free AI mock interview credit</strong> as well!
                          </p>
                          <ul style="margin: 0 0 18px 0; padding-left: 20px; font-size: 13px; line-height: 1.6; color: #94a3b8;">
                            <li><strong style="color: #e2e8f0;">No credit card required</strong> — zero friction for your friends.</li>
                            <li><strong style="color: #e2e8f0;">Unlimited invites</strong> — earn credits for every friend who joins.</li>
                            <li><strong style="color: #e2e8f0;">Real-time dashboard</strong> — track your referrals and claimed rewards.</li>
                          </ul>
                          <div>
                            <a href="${referUrl}" class="cta-button" target="_blank" style="display: inline-block; background-color: #6366f1; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 11px 22px; border-radius: 10px; box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);">
                              Get Your Referral Link &rarr;
                            </a>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- SECTION 2: JOBS & INTERNSHIP PORTAL -->
                <tr>
                  <td style="padding-bottom: 28px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: rgba(16, 185, 129, 0.05); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 14px; padding: 22px 20px;">
                      <tr>
                        <td>
                          <div style="display: inline-block; padding: 4px 10px; border-radius: 6px; background: rgba(16, 185, 129, 0.18); font-size: 11px; font-weight: 700; color: #6ee7b7; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px;">
                            💼 Veyrai Jobs &amp; Internships
                          </div>
                          <h2 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em;">
                            Verified Tech Openings + Instant AI Interview Prep
                          </h2>
                          <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #cbd5e1;">
                            Explore curated tech opportunities from top startups and leading MNCs. Browse internships, fresher roles, and high-impact engineering positions with complete salary benchmarks.
                          </p>
                          <ul style="margin: 0 0 18px 0; padding-left: 20px; font-size: 13px; line-height: 1.6; color: #94a3b8;">
                            <li><strong style="color: #e2e8f0;">100% Free &amp; Open</strong> — browse and discover opportunities without barriers.</li>
                            <li><strong style="color: #e2e8f0;">Direct Application URLs</strong> — apply straight to verified employer careers portals.</li>
                            <li><strong style="color: #e2e8f0;">1-Click AI Prep</strong> — practice mock interviews tailored to that exact role.</li>
                          </ul>
                          <div>
                            <a href="${jobsUrl}" class="cta-button" target="_blank" style="display: inline-block; background-color: #10b981; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 11px 22px; border-radius: 10px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);">
                              Explore Jobs &amp; Internships &rarr;
                            </a>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- SECTION 3: PARTNERSHIPS -->
                <tr>
                  <td style="padding-bottom: 24px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: rgba(148, 163, 184, 0.04); border: 1px solid rgba(148, 163, 184, 0.18); border-radius: 14px; padding: 22px 20px;">
                      <tr>
                        <td>
                          <div style="display: inline-block; padding: 4px 10px; border-radius: 6px; background: rgba(148, 163, 184, 0.15); font-size: 11px; font-weight: 700; color: #cbd5e1; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px;">
                            🤝 Campus &amp; Creator Partnerships
                          </div>
                          <h2 style="margin: 0 0 8px 0; font-size: 18px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em;">
                            Bring Veyrai to Your College or Community
                          </h2>
                          <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #cbd5e1;">
                            Are you a college placement coordinator, coding club lead, student community organizer, or tech content creator? We partner with student groups and institutions to provide tailored mock interview rounds, campus workshops, and sponsorship.
                          </p>
                          <div>
                            <a href="${partnerUrl}" class="cta-button" style="display: inline-block; background-color: #1e293b; color: #f8fafc; font-size: 13px; font-weight: 600; text-decoration: none; padding: 10px 20px; border-radius: 10px; border: 1px solid #334155;">
                              Talk to the Founder &rarr;
                            </a>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Signoff -->
                <tr>
                  <td style="font-size: 14px; line-height: 1.6; color: #94a3b8; padding-top: 8px;">
                    Best regards,<br>
                    <strong style="color: #ffffff;">The Veyrai Team</strong><br>
                    <span style="font-size: 12px; color: #64748b;">Autonomous Technical Interview Intelligence &bull; <a href="${appUrl}" style="color: #818cf8; text-decoration: none;">veyrai.world</a></span>
                  </td>
                </tr>

              </table>
            </td>
          </tr>

          <!-- Footer & Compliance -->
          <tr>
            <td style="padding: 28px 12px 12px 12px; text-align: center;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.6; color: #64748b;">
                    You are receiving this announcement because you are a registered member of Veyrai.
                  </td>
                </tr>
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.6; color: #64748b; padding-top: 6px;">
                    Veyrai &bull; Hyderabad, India &bull; <a href="${appUrl}/privacy" style="color: #64748b; text-decoration: underline;">Privacy Policy</a> &bull; <a href="${appUrl}/terms" style="color: #64748b; text-decoration: underline;">Terms of Service</a>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="font-size: 12px; line-height: 1.6; color: #64748b; padding-top: 8px;">
                    If you prefer not to receive platform announcements, you can 
                    <a href="${unsubscribeUrl}" target="_blank" style="color: #818cf8; text-decoration: underline;">unsubscribe here</a>.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  /**
   * Generates the plain-text fallback representation of the email.
   */
  public static renderText(params: {
    firstName: string;
    email: string;
    appUrl?: string;
  }): string {
    const { firstName, email } = params;
    const appUrl = (params.appUrl || process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world").replace(/\/$/, "");
    const token = this.generateUnsubscribeToken(email);
    const unsubscribeUrl = `${appUrl}/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;

    return `Hi ${firstName},

We are excited to share three major updates to the Veyrai ecosystem designed to accelerate your technical interview preparation, connect you directly with tech employers, and unlock complimentary practice interviews.

1. REFER & EARN: FREE AI INTERVIEW CREDITS
Invite your classmates and friends to practice technical interviews on Veyrai. When they sign up through your link, they get their first AI mock interview FREE — and you earn a free interview credit as well!
- No credit card required
- Unlimited friend invites
- Real-time rewards dashboard
Start inviting: ${appUrl}/refer-and-earn

2. VEYRAI JOBS & INTERNSHIPS PORTAL
Explore curated tech opportunities from leading technology companies.
- 100% Free & Open: No login barrier to browse
- Transparent salary and stipend benchmarks
- 1-Click AI Prep: Launch a mock interview tailored to any opening
Explore openings: ${appUrl}/jobs

3. CAMPUS & CREATOR PARTNERSHIPS
Are you a college placement coordinator, coding club lead, or campus community organizer? We partner with student groups to provide tailored mock interview rounds and sponsorship.
Get in touch: founder@veyrai.world

Best regards,
The Veyrai Team
https://veyrai.world

---
You received this email because you are a registered member of Veyrai.
Veyrai, Hyderabad, India.
To unsubscribe: ${unsubscribeUrl}
`;
  }

  /**
   * Dispatches a single email via the Resend API with sandbox / domain fallback.
   */
  public static async sendSingleEmail(params: {
    to: string;
    firstName: string;
    appUrl?: string;
    trackingEnabled?: boolean;
    isTest?: boolean;
  }): Promise<SendResult> {
    const { to, firstName, appUrl, trackingEnabled, isTest } = params;
    const apiKey = (process.env.RESEND_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    const fromAddress = (process.env.EMAIL_FROM || "Veyrai <updates@veyrai.world>").trim().replace(/^["']|["']$/g, "");

    const html = this.renderHtml({ firstName, email: to, appUrl, trackingEnabled: !isTest && trackingEnabled });
    const text = this.renderText({ firstName, email: to, appUrl });
    const subject = isTest ? `[TEST PREVIEW] ${this.CAMPAIGN_SUBJECT}` : this.CAMPAIGN_SUBJECT;

    if (!apiKey) {
      if (process.env.NODE_ENV !== "production") {
        console.log(`[EmailCampaign DEV MOCK] Sent to: ${to} (${subject})`);
        return { success: true, messageId: `mock_${Date.now()}` };
      }
      return { success: false, error: "RESEND_API_KEY_MISSING", status: 503 };
    }

    try {
      let res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [to],
          subject,
          html,
          text,
        }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({ id: `sent_${Date.now()}` }));
        return { success: true, messageId: data.id, status: res.status };
      }

      // If custom sender is rejected with 403 / 422 and recipient is founder, retry via sandbox
      const isFounderRecipient = to.toLowerCase().trim() === "dilip.madagari@gmail.com";
      if ((res.status === 403 || res.status === 422) && isFounderRecipient && fromAddress !== "Veyrai <onboarding@resend.dev>") {
        console.warn(`[EmailCampaignService] Resend rejected custom sender for founder test (HTTP ${res.status}). Retrying via sandbox sender (onboarding@resend.dev)...`);
        const fallbackRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "Veyrai <onboarding@resend.dev>",
            to: [to],
            subject,
            html,
            text,
          }),
        });

        if (fallbackRes.ok) {
          const fbData = await fallbackRes.json().catch(() => ({ id: `sent_fb_${Date.now()}` }));
          return { success: true, messageId: fbData.id, status: fallbackRes.status };
        }

        const fbErr = await fallbackRes.text();
        return { success: false, error: fbErr, status: fallbackRes.status };
      }

      const errText = await res.text();
      return { success: false, error: errText, status: res.status };
    } catch (err: any) {
      return { success: false, error: err.message, status: 500 };
    }
  }

  /**
   * Sends a test preview email to the specified address.
   */
  public static async sendTestPreview(targetEmail: string, appUrl?: string): Promise<SendResult> {
    return this.sendSingleEmail({
      to: targetEmail,
      firstName: "Founder",
      appUrl,
      isTest: true,
      trackingEnabled: false,
    });
  }

  /**
   * Resets the campaign so that failed messages can be retried once domain verification is complete.
   */
  public static async resetCampaignState(params: { retryOnlyFailed?: boolean } = {}) {
    const { retryOnlyFailed = true } = params;
    const { campaign } = await this.getOrCreateCampaign();

    if (retryOnlyFailed) {
      await db.emailCampaignMessage.updateMany({
        where: {
          campaignId: campaign.id,
          status: "FAILED",
        },
        data: {
          status: "PENDING",
          error: null,
        },
      });

      return db.emailCampaign.update({
        where: { id: campaign.id },
        data: {
          status: "APPROVED",
          failedCount: 0,
        },
      });
    } else {
      await db.emailCampaignMessage.deleteMany({
        where: { campaignId: campaign.id },
      });

      return db.emailCampaign.update({
        where: { id: campaign.id },
        data: {
          status: "APPROVED",
          sentCount: 0,
          failedCount: 0,
        },
      });
    }
  }

  /**
   * Approves the campaign. Only approved campaigns can be executed in bulk.
   */
  public static async approveCampaign(adminUserId: string) {
    const { campaign } = await this.getOrCreateCampaign();

    return db.emailCampaign.update({
      where: { id: campaign.id },
      data: {
        status: "APPROVED",
        approvedByUserId: adminUserId,
        approvedAt: new Date(),
      },
    });
  }

  /**
   * Executes the live bulk email campaign with rate-limiting, strict idempotency,
   * error isolation, and persistent ledger updates.
   *
   * Rate limit: ~4 requests/second (250ms interval) to comfortably stay within Resend standard tier limits.
   */
  public static async executeBulkDispatch(params: {
    adminUserId: string;
    appUrl?: string;
    batchDelayMs?: number;
  }) {
    const { adminUserId, appUrl } = params;
    const batchDelayMs = params.batchDelayMs ?? 250;

    const { campaign, audit } = await this.getOrCreateCampaign();

    // Must be approved before live sending
    if (campaign.status !== "APPROVED" && campaign.status !== "SENDING") {
      throw new Error(`Campaign must be approved before execution. Current status: ${campaign.status}`);
    }

    await db.emailCampaign.update({
      where: { id: campaign.id },
      data: {
        status: "SENDING",
        startedAt: campaign.startedAt || new Date(),
      },
    });

    const eligible = audit.eligibleRecipients;
    let sentCount = campaign.sentCount;
    let failedCount = campaign.failedCount;
    let quotaHit = false;
    let quotaErrorMessage: string | null = null;

    console.log(`[EmailCampaignService] Beginning bulk send for ${eligible.length} eligible recipients...`);

    const CHUNK_SIZE = 2; // Strict 2 req/batch to stay within Resend's rate limits
    for (let c = 0; c < eligible.length; c += CHUNK_SIZE) {
      if (quotaHit) break;

      const chunk = eligible.slice(c, c + CHUNK_SIZE);

      await Promise.all(
        chunk.map(async (recipient) => {
          if (quotaHit) return;

          // Check existing message ledger entry for idempotency
          const existingMessage = await db.emailCampaignMessage.findUnique({
            where: {
              campaignId_userId: {
                campaignId: campaign.id,
                userId: recipient.userId,
              },
            },
          });

          if (existingMessage && existingMessage.status === "SENT") {
            return;
          }

          // Upsert ledger record as PENDING
          const ledgerEntry = await db.emailCampaignMessage.upsert({
            where: {
              campaignId_userId: {
                campaignId: campaign.id,
                userId: recipient.userId,
              },
            },
            create: {
              campaignId: campaign.id,
              userId: recipient.userId,
              recipientEmail: recipient.email,
              recipientName: recipient.name,
              status: "PENDING",
              attempts: 1,
            },
            update: {
              attempts: { increment: 1 },
            },
          });

          // Dispatch email
          const result = await this.sendSingleEmail({
            to: recipient.email,
            firstName: recipient.firstName,
            appUrl,
            trackingEnabled: true,
            isTest: false,
          });

          if (result.success) {
            sentCount++;
            await db.emailCampaignMessage.update({
              where: { id: ledgerEntry.id },
              data: {
                status: "SENT",
                resendMessageId: result.messageId,
                sentAt: new Date(),
                error: null,
              },
            });
          } else {
            failedCount++;
            const isQuota = result.status === 429 ||
              (result.error && (result.error.includes("daily_quota_exceeded") || result.error.includes("daily email sending quota")));

            if (isQuota) {
              quotaHit = true;
              quotaErrorMessage = result.error || "Resend daily email sending quota reached.";
            }

            await db.emailCampaignMessage.update({
              where: { id: ledgerEntry.id },
              data: {
                status: "FAILED",
                error: result.error?.substring(0, 500) || "Unknown delivery error",
              },
            });
            console.warn(`[EmailCampaignService] Send failed for ${recipient.email}: ${result.error}`);
          }
        })
      );

      // Periodically persist progress counters
      await db.emailCampaign.update({
        where: { id: campaign.id },
        data: { sentCount, failedCount },
      }).catch(() => {});

      if (quotaHit) {
        console.warn(`[EmailCampaignService] Quota hit detected. Halting bulk dispatch gracefully.`);
        break;
      }

      // Rate limit delay between concurrent batches (600ms = ~3.3 req/sec max with chunk 2)
      if (c + CHUNK_SIZE < eligible.length) {
        await new Promise((resolve) => setTimeout(resolve, Math.max(batchDelayMs, 600)));
      }
    }

    // Mark campaign state
    const finalStatus = quotaHit ? "PAUSED_QUOTA_EXCEEDED" : "COMPLETED";
    const finalCampaign = await db.emailCampaign.update({
      where: { id: campaign.id },
      data: {
        status: finalStatus,
        completedAt: quotaHit ? null : new Date(),
        sentCount,
        failedCount,
      },
    });

    console.log(`[EmailCampaignService] Bulk campaign finished (${finalStatus}). Sent: ${sentCount}, Failed: ${failedCount}`);

    return {
      campaign: finalCampaign,
      sentCount,
      failedCount,
      totalEligible: eligible.length,
      quotaExceeded: quotaHit,
      errorMessage: quotaErrorMessage,
    };
  }

  /**
   * Records an unsubscribe request with cryptographic verification.
   */
  public static async unsubscribe(email: string, token: string, reason?: string) {
    const normalized = (email || "").toLowerCase().trim();
    if (!this.verifyUnsubscribeToken(normalized, token)) {
      throw new Error("Invalid or expired unsubscribe authorization token.");
    }

    return db.emailUnsubscribe.upsert({
      where: { email: normalized },
      create: {
        email: normalized,
        reason: reason || "USER_OPT_OUT",
        campaign: this.CAMPAIGN_KEY,
      },
      update: {
        reason: reason || "USER_OPT_OUT",
      },
    });
  }

  /**
   * Tracks a link click and redirects to the target destination.
   */
  public static async recordClick(target: "referral" | "jobs" | "partner", campaignKey?: string) {
    const key = campaignKey || this.CAMPAIGN_KEY;
    try {
      const field =
        target === "referral"
          ? "referralClicks"
          : target === "jobs"
          ? "jobsClicks"
          : "partnerClicks";

      await db.emailCampaign.updateMany({
        where: { campaignKey: key },
        data: {
          [field]: { increment: 1 },
        },
      });
    } catch (err: any) {
      console.warn(`[EmailCampaignService] Failed to record click for ${target}:`, err.message);
    }
  }
}
