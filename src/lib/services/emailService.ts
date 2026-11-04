/**
 * Veyrai — Transactional Email Delivery Service
 *
 * Handles transactional emails (password reset verification codes, interview scorecards, alerts)
 * via Resend API and verified domain mailer infrastructure.
 */

import { maskEmail, normalizeEmail } from "../auth.ts";

export interface EmailSendResult {
  success: boolean;
  id?: string;
  error?: string;
  status?: number;
  simulated?: boolean;
}

export class EmailService {
  /**
   * Primary verified sender address on the production domain (veyrai.world).
   */
  public static readonly DEFAULT_FROM = "Veyrai Security <security@veyrai.world>";
  public static readonly FALLBACK_FROM = "Veyrai <notifications@veyrai.world>";
  public static readonly SANDBOX_FROM = "Veyrai <onboarding@resend.dev>";
  public static readonly FOUNDER_EMAIL = "dilip.madagari@gmail.com";

  /**
   * Checks whether a live production email delivery provider is configured.
   */
  public static isEmailConfigured(): boolean {
    const key = process.env.RESEND_API_KEY;
    return !!key && key.trim().length > 0;
  }

  /**
   * Dispatches a cryptographically secure 6-digit password reset verification email.
   */
  public static async sendPasswordResetEmail(params: {
    to: string;
    code: string;
    appUrl?: string;
  }): Promise<EmailSendResult> {
    const { to, code } = params;
    const cleanTo = normalizeEmail(to);
    const appUrl = (params.appUrl || process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world").replace(/\/$/, "");
    const apiKey = (process.env.RESEND_API_KEY || "").trim().replace(/^["']|["']$/g, "");

    // Resolve sender address: default to verified production domain
    let fromAddress = (process.env.EMAIL_FROM || this.DEFAULT_FROM).trim().replace(/^["']|["']$/g, "");

    // Resend Sandbox Constraint Handling:
    // "onboarding@resend.dev" can ONLY send testing emails to the registered account owner (dilip.madagari@gmail.com).
    // If the configured fromAddress is the sandbox address but the recipient is any other user,
    // automatically promote to the verified domain sender to prevent 403 delivery failures.
    if (fromAddress.toLowerCase().includes("onboarding@resend.dev") && cleanTo !== this.FOUNDER_EMAIL) {
      fromAddress = this.DEFAULT_FROM;
    }

    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset your Veyrai password</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #06070d; color: #f1f5f9; margin: 0; padding: 0; }
    .container { max-width: 560px; margin: 40px auto; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 16px; padding: 40px; }
    .brand { display: flex; align-items: center; margin-bottom: 28px; }
    .brand-title { font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.02em; }
    .brand-accent { color: #6366f1; }
    h1 { font-size: 22px; font-weight: 700; color: #ffffff; margin-top: 0; margin-bottom: 12px; }
    p { font-size: 14px; line-height: 1.6; color: #94a3b8; margin: 12px 0; }
    .code-box { background: #090d16; border: 1px solid #312e81; border-radius: 12px; padding: 24px; text-align: center; margin: 28px 0; }
    .code { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 36px; font-weight: 800; letter-spacing: 10px; color: #818cf8; }
    .expiry { font-size: 12px; color: #64748b; margin-top: 8px; }
    .footer { border-top: 1px solid #1e293b; margin-top: 32px; padding-top: 20px; font-size: 12px; color: #64748b; text-align: center; }
    .security-note { font-size: 13px; color: #cbd5e1; background: rgba(99, 102, 241, 0.08); border-left: 3px solid #6366f1; padding: 12px 16px; border-radius: 4px; margin: 20px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="brand">
      <div class="brand-title">VEYRAI<span class="brand-accent">.AI</span></div>
    </div>
    <h1>Reset your Veyrai password</h1>
    <p>We received a request to reset the password for your Veyrai account associated with this email address.</p>
    
    <div class="code-box">
      <div class="code">${code}</div>
      <div class="expiry">This verification code expires in 10 minutes</div>
    </div>

    <div class="security-note">
      <strong>Security notice:</strong> If you did not request a password reset, you can safely ignore this email. Your existing password remains secure and will not change.
    </div>

    <p>To complete your password update, return to Veyrai and enter the 6-digit code above.</p>

    <div class="footer">
      &copy; ${new Date().getFullYear()} Veyrai. Autonomous Human Interview Intelligence Platform.<br>
      <a href="${appUrl}" style="color: #6366f1; text-decoration: none;">Veyrai.world</a>
    </div>
  </div>
</body>
</html>
    `.trim();

    const textContent = `
Reset your Veyrai password

Your 6-digit verification code is: ${code}

This code expires in 10 minutes.

If you did not request this password reset, please ignore this email. Your account remains secure.

— The Veyrai Security Team
${appUrl}
    `.trim();

    // 1. If Resend API key is present, attempt live dispatch
    if (apiKey) {
      try {
        let res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [cleanTo],
            subject: "Reset your Veyrai password",
            html: htmlContent,
            text: textContent,
          }),
        });

        if (res.ok) {
          const data = await res.json().catch(() => ({ id: `sent_${Date.now()}` }));
          console.log(
            `[EmailService] Password reset verification code dispatched successfully to ${maskEmail(cleanTo)} (Resend ID: ${data.id})`
          );
          return { success: true, id: data.id, status: res.status };
        }

        const errText = await res.text();
        console.warn(
          `[EmailService] Resend dispatch returned HTTP ${res.status} for ${maskEmail(cleanTo)}: ${errText}`
        );

        // Smart Fallback 1: If sender was rejected (e.g. unverified custom address), retry via verified fallback address
        if ((res.status === 403 || res.status === 422) && fromAddress !== this.FALLBACK_FROM) {
          console.log(`[EmailService] Retrying via fallback sender (${this.FALLBACK_FROM})...`);
          const fallbackRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: this.FALLBACK_FROM,
              to: [cleanTo],
              subject: "Reset your Veyrai password",
              html: htmlContent,
              text: textContent,
            }),
          });

          if (fallbackRes.ok) {
            const fbData = await fallbackRes.json().catch(() => ({ id: `sent_${Date.now()}` }));
            console.log(
              `[EmailService] Fallback dispatch succeeded for ${maskEmail(cleanTo)} (Resend ID: ${fbData.id})`
            );
            return { success: true, id: fbData.id, status: fallbackRes.status };
          }
          const fbErr = await fallbackRes.text();
          console.warn(`[EmailService] Fallback dispatch failed (${fallbackRes.status}): ${fbErr}`);
        }

        // Smart Fallback 2: If recipient is the account owner and domain has temporary DNS issues, try sandbox sender
        if ((res.status === 403 || res.status === 422) && cleanTo === this.FOUNDER_EMAIL) {
          console.log(`[EmailService] Founder recipient fallback: retrying via sandbox sender (${this.SANDBOX_FROM})...`);
          const sandboxRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: this.SANDBOX_FROM,
              to: [cleanTo],
              subject: "Reset your Veyrai password",
              html: htmlContent,
              text: textContent,
            }),
          });

          if (sandboxRes.ok) {
            const sbData = await sandboxRes.json().catch(() => ({ id: `sent_${Date.now()}` }));
            return { success: true, id: sbData.id, status: sandboxRes.status };
          }
        }

        // Local development / CI test sandbox fallback
        if ((res.status === 422 || res.status === 403) && process.env.NODE_ENV !== "production") {
          console.log(`\n======================================================`);
          console.log(`[EmailService DEV FALLBACK: Sandbox restricted to verified domain]`);
          console.log(`Recipient: ${maskEmail(cleanTo)}`);
          console.log(`Valid: 10 minutes`);
          console.log(`======================================================\n`);
          return { success: true, simulated: true };
        }

        return { success: false, error: "EMAIL_DELIVERY_REJECTED", status: res.status };
      } catch (err: any) {
        console.error(`[EmailService] Network exception during email dispatch:`, err.message);
        return { success: false, error: err.message, status: 500 };
      }
    }

    // 2. Non-production / Local development simulation fallback when API key is missing
    if (process.env.NODE_ENV !== "production") {
      console.log(`\n======================================================`);
      console.log(`[EmailService DEV MOCK] Password Reset Verification Code`);
      console.log(`Recipient: ${maskEmail(cleanTo)}`);
      console.log(`Valid: 10 minutes`);
      console.log(`======================================================\n`);
      return { success: true, simulated: true };
    }

    // 3. In production, unconfigured email must fail explicitly
    return {
      success: false,
      error: "EMAIL_PROVIDER_NOT_CONFIGURED",
      status: 503,
    };
  }
}
