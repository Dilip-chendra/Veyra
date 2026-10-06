/**
 * Veyra AI — Transactional Email Delivery Service
 *
 * Handles transactional emails (password reset verification codes, interview scorecards, alerts)
 * via Resend API and extensible mailer infrastructure.
 */

export interface EmailSendResult {
  success: boolean;
  id?: string;
  error?: string;
  status?: number;
  simulated?: boolean;
}

export class EmailService {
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
    const appUrl = params.appUrl || process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const fromAddress = process.env.EMAIL_FROM?.trim() || "Veyra AI <onboarding@resend.dev>";

    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset your Veyra password</title>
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
      <div class="brand-title">VEYRA<span class="brand-accent">.AI</span></div>
    </div>
    <h1>Reset your Veyra password</h1>
    <p>We received a request to reset the password for your Veyra AI account associated with this email address.</p>
    
    <div class="code-box">
      <div class="code">${code}</div>
      <div class="expiry">This verification code expires in 10 minutes</div>
    </div>

    <div class="security-note">
      <strong>Security notice:</strong> If you did not request a password reset, you can safely ignore this email. Your existing password remains secure and will not change.
    </div>

    <p>To complete your password update, return to Veyra and enter the 6-digit code above.</p>

    <div class="footer">
      &copy; ${new Date().getFullYear()} Veyra AI. Autonomous Human Interview Intelligence Platform.<br>
      <a href="${appUrl}" style="color: #6366f1; text-decoration: none;">veyrai.world</a>
    </div>
  </div>
</body>
</html>

    `.trim();

    const textContent = `
Reset your Veyra password

Your 6-digit verification code is: ${code}

This code expires in 10 minutes.

If you did not request this password reset, please ignore this email. Your account remains secure.

— The Veyra AI Security Team
${appUrl}
    `.trim();

    // 1. If Resend API key is present, attempt dispatch
    if (apiKey) {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [to],
            subject: "Reset your Veyra password",
            html: htmlContent,
            text: textContent,
          }),
        });

        if (res.ok) {
          const data = await res.json().catch(() => ({ id: "sent" }));
          return { success: true, id: data.id, status: res.status };
        }

        const errText = await res.text();
        console.warn(`[EmailService] Resend dispatch returned HTTP ${res.status}: ${errText}`);

        // If non-production and Resend rejects unwhitelisted domain (HTTP 422 in sandbox), provide dev fallback
        if (res.status === 422 && process.env.NODE_ENV !== "production") {
          console.log(`\n======================================================`);
          console.log(`[EmailService DEV FALLBACK: Sandbox restricted to verified domain]`);
          console.log(`Recipient: ${to}`);
          console.log(`Verification Code: ${code}`);
          console.log(`Valid: 10 minutes`);
          console.log(`======================================================\n`);
          return { success: true, simulated: true };
        }

        // If custom domain is unverified, fallback to Resend verified sandbox sender
        if (res.status === 403 && fromAddress !== "Veyra AI <onboarding@resend.dev>") {
          console.log(`[EmailService] Retrying via Resend sandbox sender (onboarding@resend.dev)...`);
          const fallbackRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "Veyra AI <onboarding@resend.dev>",
              to: [to],
              subject: "Reset your Veyra password",
              html: htmlContent,
              text: textContent,
            }),
          });

          if (fallbackRes.ok) {
            const fbData = await fallbackRes.json().catch(() => ({ id: "sent" }));
            return { success: true, id: fbData.id, status: fallbackRes.status };
          }
          const fbErrText = await fallbackRes.text();
          console.warn(`[EmailService] Fallback dispatch failed (${fallbackRes.status}): ${fbErrText}`);
        }

        return { success: false, error: errText, status: res.status };
      } catch (err: any) {
        console.error(`[EmailService] Network exception during email dispatch:`, err.message);
        return { success: false, error: err.message, status: 500 };
      }
    }

    // 2. Non-production / Local development simulation fallback
    if (process.env.NODE_ENV !== "production") {
      console.log(`\n======================================================`);
      console.log(`[EmailService DEV MOCK] Password Reset Verification Code`);
      console.log(`Recipient: ${to}`);
      console.log(`Verification Code: ${code}`);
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
