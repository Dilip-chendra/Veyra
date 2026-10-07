export interface EmailIntelligenceResult {
  email: string;
  normalizedEmail: string;
  canonicalEmail: string; // Stripped of plus-addressing for risk correlation
  domain: string;
  isValid: boolean;
  isDisposable: boolean;
  isRoleBased: boolean;
  domainClass: "FREE_CONSUMER" | "ACADEMIC" | "CORPORATE" | "DISPOSABLE" | "UNKNOWN";
  riskScore: number; // 0-100
}

export class EmailIntelligenceService {
  private static readonly DISPOSABLE_DOMAINS = new Set([
    "mailinator.com",
    "tempmail.com",
    "10minutemail.com",
    "guerrillamail.com",
    "guerrillamailblock.com",
    "sharklasers.com",
    "grr.la",
    "yopmail.com",
    "yopmail.net",
    "trashmail.com",
    "trashmail.me",
    "trashmail.net",
    "getairmail.com",
    "dispostable.com",
    "throwawaymail.com",
    "mohmal.com",
    "burnermail.io",
    "temp-mail.org",
    "fakemailgenerator.com",
    "emailondeck.com",
    "inboxkitten.com",
    "mytemp.email",
    "crazymailing.com",
    "mailnesia.com",
    "nada.ltd",
    "getnada.com",
    "minuteinbox.com",
    "tempinbox.com",
    "generator.email",
    "harakirimail.com",
    "maildrop.cc",
    "discard.email",
    "spam4.me",
    "bccto.me",
    "chacuo.net",
    "027168.com",
    "tmail.ws",
    "fakeinbox.com",
    "fakemail.net",
    "armyspy.com",
    "cuvox.de",
    "dayrep.com",
    "fleckens.hu",
    "gustr.com",
    "jourrapide.com",
    "rhyta.com",
    "superrito.com",
    "teleworm.us",
    "einrot.com",
  ]);

  private static readonly ROLE_PREFIXES = new Set([
    "admin",
    "administrator",
    "support",
    "billing",
    "sales",
    "info",
    "contact",
    "help",
    "marketing",
    "jobs",
    "careers",
    "hr",
    "team",
    "office",
    "security",
    "privacy",
    "compliance",
    "legal",
    "press",
    "media",
    "test",
    "demo",
    "noreply",
    "no-reply",
  ]);

  private static readonly FREE_CONSUMER_DOMAINS = new Set([
    "gmail.com",
    "googlemail.com",
    "yahoo.com",
    "yahoo.co.in",
    "yahoo.co.uk",
    "outlook.com",
    "hotmail.com",
    "live.com",
    "icloud.com",
    "me.com",
    "protonmail.com",
    "proton.me",
    "zoho.com",
    "aol.com",
    "gmx.com",
    "mail.com",
  ]);

  /**
   * Analyzes and enriches an email address for fraud/abuse risk.
   */
  public static analyze(email: string): EmailIntelligenceResult {
    const raw = (email || "").trim();
    const normalized = raw.toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalized)) {
      return {
        email: raw,
        normalizedEmail: normalized,
        canonicalEmail: normalized,
        domain: "",
        isValid: false,
        isDisposable: false,
        isRoleBased: false,
        domainClass: "UNKNOWN",
        riskScore: 90,
      };
    }

    const [localPart, domain] = normalized.split("@");

    // Canonical representation for identity correlation (stripping plus-tags)
    const baseLocalPart = localPart.split("+")[0].replace(/\./g, "");
    const canonicalEmail = `${baseLocalPart}@${domain}`;

    const isDisposable = this.DISPOSABLE_DOMAINS.has(domain);
    const isRoleBased = this.ROLE_PREFIXES.has(localPart.split("+")[0]);

    let domainClass: EmailIntelligenceResult["domainClass"] = "CORPORATE";
    if (isDisposable) {
      domainClass = "DISPOSABLE";
    } else if (this.FREE_CONSUMER_DOMAINS.has(domain)) {
      domainClass = "FREE_CONSUMER";
    } else if (domain.endsWith(".edu") || domain.endsWith(".ac.in") || domain.endsWith(".edu.in") || domain.endsWith(".ac.uk")) {
      domainClass = "ACADEMIC";
    }

    let riskScore = 0;
    if (isDisposable) {
      riskScore = 95;
    } else if (isRoleBased) {
      riskScore = 40;
    } else if (localPart.includes("+")) {
      riskScore = 15; // Mild signal for plus-addressing
    }

    // Academic emails get a trust discount
    if (domainClass === "ACADEMIC") {
      riskScore = Math.max(0, riskScore - 10);
    }

    return {
      email: raw,
      normalizedEmail: normalized,
      canonicalEmail,
      domain,
      isValid: true,
      isDisposable,
      isRoleBased,
      domainClass,
      riskScore,
    };
  }

  public static isDisposable(email: string): boolean {
    return this.analyze(email).isDisposable;
  }
}
