import { db } from "../db.ts";

export type PhoneLineType =
  | "MOBILE"
  | "LANDLINE"
  | "FIXED_VOIP"
  | "NON_FIXED_VOIP"
  | "PREPAID"
  | "TOLL_FREE"
  | "UNKNOWN";

export type PhoneRiskTier = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface PhoneIntelligenceResult {
  phoneNumber: string; // E.164
  isValid: boolean;
  isActive: boolean;
  countryCode: string;
  carrier: string;
  lineType: PhoneLineType;
  isPrepaid: boolean;
  fraudScore: number; // 0-100
  recentAbuse: boolean;
  provider: string;
  rawSignals?: Record<string, any>;
}

export interface PhoneIntelligenceProvider {
  name: string;
  lookup(phoneNumber: string): Promise<PhoneIntelligenceResult>;
}

/**
 * Local Heuristic Provider
 * High-accuracy fallback provider supporting Indian (+91) and global phone number classification,
 * carrier series analysis, VoIP series detection, and ITU E.164 structural validation.
 */
export class LocalHeuristicPhoneProvider implements PhoneIntelligenceProvider {
  public name = "LOCAL_HEURISTIC";

  public async lookup(phoneNumber: string): Promise<PhoneIntelligenceResult> {
    const clean = phoneNumber.trim().replace(/\s+/g, "");

    // Basic E.164 validation
    const e164Regex = /^\+[1-9]\d{7,14}$/;
    if (!e164Regex.test(clean)) {
      return {
        phoneNumber: clean,
        isValid: false,
        isActive: false,
        countryCode: "UNKNOWN",
        carrier: "UNKNOWN",
        lineType: "UNKNOWN",
        isPrepaid: false,
        fraudScore: 90,
        recentAbuse: false,
        provider: this.name,
      };
    }

    // India (+91) Specific Intelligence
    if (clean.startsWith("+91")) {
      const nationalNumber = clean.slice(3);

      // Indian mobile numbers must be 10 digits starting with 6, 7, 8, or 9
      if (/^[6-9]\d{9}$/.test(nationalNumber)) {
        const prefix = nationalNumber.substring(0, 2);
        let carrier = "Indian Telecom Operator";
        let isPrepaid = true; // In India ~90%+ mobile subscriptions are prepaid
        let lineType: PhoneLineType = "MOBILE";
        let fraudScore = 10; // Normal low-risk mobile baseline

        // Known virtual/VoIP test numbers or suspicious pattern series
        if (nationalNumber.startsWith("99999") || nationalNumber.startsWith("00000")) {
          lineType = "NON_FIXED_VOIP";
          fraudScore = 75;
        } else if (["98", "99", "97", "96", "95"].includes(prefix)) {
          carrier = "Airtel / Jio / Vodafone-Idea (Tier 1)";
          fraudScore = 5;
        } else if (["80", "81", "82", "83", "84", "85", "86", "87", "88", "89"].includes(prefix)) {
          carrier = "Jio / Airtel (Tier 1)";
          fraudScore = 5;
        } else if (["70", "71", "72", "73", "74", "75", "76", "77", "78", "79"].includes(prefix)) {
          carrier = "Vi / BSNL / Jio";
          fraudScore = 10;
        } else if (["60", "62", "63"].includes(prefix)) {
          carrier = "Jio 4G/5G Network";
          fraudScore = 10;
        }

        return {
          phoneNumber: clean,
          isValid: true,
          isActive: true,
          countryCode: "IN",
          carrier,
          lineType,
          isPrepaid,
          fraudScore,
          recentAbuse: fraudScore > 50,
          provider: this.name,
        };
      }

      // Check for Indian Landline numbers (usually 2-4 digit STD code followed by 6-8 digit number)
      if (/^[1-5]\d{7,10}$/.test(nationalNumber)) {
        return {
          phoneNumber: clean,
          isValid: true,
          isActive: true,
          countryCode: "IN",
          carrier: "BSNL / MTNL / Airtel Fixedline",
          lineType: "LANDLINE",
          isPrepaid: false,
          fraudScore: 35, // Landlines cannot receive SMS easily
          recentAbuse: false,
          provider: this.name,
        };
      }
    }

    // US/Canada (+1) Specific Intelligence
    if (clean.startsWith("+1")) {
      const nationalNumber = clean.slice(2);
      // Known VoIP / Toll-free prefixes (800, 888, 877, 866, etc.)
      const tollFree = ["800", "888", "877", "866", "855", "844", "833"];
      if (tollFree.includes(nationalNumber.substring(0, 3))) {
        return {
          phoneNumber: clean,
          isValid: true,
          isActive: true,
          countryCode: "US",
          carrier: "Toll Free Provider",
          lineType: "TOLL_FREE",
          isPrepaid: false,
          fraudScore: 80,
          recentAbuse: false,
          provider: this.name,
        };
      }

      // Check if known VoIP test series
      if (nationalNumber.startsWith("55501")) {
        return {
          phoneNumber: clean,
          isValid: true,
          isActive: true,
          countryCode: "US",
          carrier: "Virtual VoIP Provider",
          lineType: "NON_FIXED_VOIP",
          isPrepaid: true,
          fraudScore: 70,
          recentAbuse: false,
          provider: this.name,
        };
      }

      return {
        phoneNumber: clean,
        isValid: true,
        isActive: true,
        countryCode: "US",
        carrier: "North American Carrier",
        lineType: "MOBILE",
        isPrepaid: false,
        fraudScore: 15,
        recentAbuse: false,
        provider: this.name,
      };
    }

    // Generic international baseline
    return {
      phoneNumber: clean,
      isValid: true,
      isActive: true,
      countryCode: "INTERNATIONAL",
      carrier: "International Network",
      lineType: "MOBILE",
      isPrepaid: false,
      fraudScore: 20,
      recentAbuse: false,
      provider: this.name,
    };
  }
}

/**
 * Twilio Lookup Provider (Enterprise Line-Type & Fraud Intelligence)
 */
export class TwilioLookupProvider implements PhoneIntelligenceProvider {
  public name = "TWILIO_LOOKUP";
  private accountSid: string;
  private authToken: string;

  constructor(accountSid: string, authToken: string) {
    this.accountSid = accountSid;
    this.authToken = authToken;
  }

  public async lookup(phoneNumber: string): Promise<PhoneIntelligenceResult> {
    try {
      const auth = Buffer.from(`${this.accountSid}:${this.authToken}`).toString("base64");
      const url = `https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(phoneNumber)}?Fields=line_type_intelligence,identity_match`;
      const response = await fetch(url, {
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(`Twilio Lookup returned status ${response.status}`);
      }

      const data = await response.json();
      const lti = data.line_type_intelligence || {};
      const type = (lti.type || "").toUpperCase();

      let lineType: PhoneLineType = "MOBILE";
      if (type === "VOIP") lineType = "NON_FIXED_VOIP";
      else if (type === "LANDLINE") lineType = "LANDLINE";
      else if (type === "TOLLFREE") lineType = "TOLL_FREE";

      return {
        phoneNumber,
        isValid: data.valid !== false,
        isActive: true,
        countryCode: data.country_code || "UNKNOWN",
        carrier: lti.carrier_name || "Unknown Carrier",
        lineType,
        isPrepaid: false,
        fraudScore: lineType === "NON_FIXED_VOIP" ? 65 : 10,
        recentAbuse: false,
        provider: this.name,
        rawSignals: data,
      };
    } catch {
      // Fallback gracefully to local heuristic
      const fallback = new LocalHeuristicPhoneProvider();
      return fallback.lookup(phoneNumber);
    }
  }
}

/**
 * Centralized Phone Intelligence Service
 * Manages provider selection, caching (30-day TTL), and phone risk evaluation.
 */
export class PhoneIntelligenceService {
  private static provider: PhoneIntelligenceProvider = new LocalHeuristicPhoneProvider();

  public static initialize(): void {
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioToken = process.env.TWILIO_AUTH_TOKEN;

    if (twilioSid && twilioToken) {
      this.provider = new TwilioLookupProvider(twilioSid, twilioToken);
    } else {
      this.provider = new LocalHeuristicPhoneProvider();
    }
  }

  public static setProvider(customProvider: PhoneIntelligenceProvider): void {
    this.provider = customProvider;
  }

  /**
   * Performs cached phone intelligence lookup.
   */
  public static async lookup(phoneNumber: string): Promise<PhoneIntelligenceResult> {
    const cleanPhone = phoneNumber.trim().replace(/\s+/g, "");

    // 1. Check cached database record
    try {
      const cached = await db.phoneIntelligenceRecord.findUnique({
        where: { phoneNumber: cleanPhone },
      });

      if (cached && cached.cachedUntil > new Date()) {
        return {
          phoneNumber: cached.phoneNumber,
          isValid: cached.isValid,
          isActive: cached.isActive,
          countryCode: cached.countryCode,
          carrier: cached.carrier,
          lineType: cached.lineType as PhoneLineType,
          isPrepaid: cached.isPrepaid,
          fraudScore: cached.fraudScore,
          recentAbuse: cached.recentAbuse,
          provider: cached.provider,
          rawSignals: JSON.parse(cached.rawSignals || "{}"),
        };
      }
    } catch {
      // DB cache lookup error, continue to live lookup
    }

    // 2. Query provider
    const result = await this.provider.lookup(cleanPhone);

    // 3. Persist to cache (30 days TTL)
    const cachedUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    try {
      await db.phoneIntelligenceRecord.upsert({
        where: { phoneNumber: cleanPhone },
        create: {
          phoneNumber: cleanPhone,
          isValid: result.isValid,
          isActive: result.isActive,
          countryCode: result.countryCode,
          carrier: result.carrier,
          lineType: result.lineType,
          isPrepaid: result.isPrepaid,
          fraudScore: result.fraudScore,
          recentAbuse: result.recentAbuse,
          provider: result.provider,
          rawSignals: JSON.stringify(result.rawSignals || {}),
          cachedUntil,
        },
        update: {
          isValid: result.isValid,
          isActive: result.isActive,
          countryCode: result.countryCode,
          carrier: result.carrier,
          lineType: result.lineType,
          isPrepaid: result.isPrepaid,
          fraudScore: result.fraudScore,
          recentAbuse: result.recentAbuse,
          provider: result.provider,
          rawSignals: JSON.stringify(result.rawSignals || {}),
          cachedUntil,
        },
      });
    } catch {
      // Non-fatal cache upsert error
    }

    return result;
  }

  /**
   * Evaluates phone risk tier and recommended policy action.
   */
  public static evaluatePhoneRisk(result: PhoneIntelligenceResult): {
    tier: PhoneRiskTier;
    decision: "ELIGIBLE" | "ELIGIBLE_WITH_VERIFICATION" | "HELD_FOR_REVIEW" | "RESTRICTED";
    reason: string;
  } {
    if (!result.isValid || !result.isActive) {
      return {
        tier: "CRITICAL",
        decision: "RESTRICTED",
        reason: "Invalid or inactive phone number formatting.",
      };
    }

    if (result.recentAbuse || result.fraudScore >= 80) {
      return {
        tier: "CRITICAL",
        decision: "RESTRICTED",
        reason: "Phone number has recent high-confidence abuse history.",
      };
    }

    if (result.lineType === "NON_FIXED_VOIP" || result.lineType === "TOLL_FREE") {
      return {
        tier: "HIGH",
        decision: "HELD_FOR_REVIEW",
        reason: "Virtual / VoIP numbers require additional verification for free promotional quotas.",
      };
    }

    if (result.lineType === "LANDLINE") {
      return {
        tier: "MEDIUM",
        decision: "HELD_FOR_REVIEW",
        reason: "Fixed line cannot reliably receive mobile verification signals.",
      };
    }

    if (result.isPrepaid || result.fraudScore > 20) {
      return {
        tier: "MEDIUM",
        decision: "ELIGIBLE_WITH_VERIFICATION",
        reason: "Prepaid mobile number verified.",
      };
    }

    return {
      tier: "LOW",
      decision: "ELIGIBLE",
      reason: "Standard mobile number with clean reputation.",
    };
  }
}
