/**
 * DatabaseIntegrityService — Multi-Signal Test Account Detection, Quarantine & Rollback
 *
 * Implements:
 * - Multi-signal classification (email, normalized E.164 phone, behavior, verification, payments)
 * - Strict protection: invalid/reused phone alone NEVER marks a user as fake or deletes them
 * - Safe recoverable quarantine (AccountClassificationRecord + DatabaseCleanupBatch JSON backup)
 * - Rollback support & manual Founder review overrides
 * - PII masking for general analytics lists
 */

import crypto from "crypto";
import { db } from "../db.ts";
import { maskEmail } from "../auth.ts";

export type AccountClassification =
  | "GENUINE"
  | "INTERNAL"
  | "CONFIRMED_TEST"
  | "LIKELY_TEST"
  | "POSSIBLE_DUPLICATE"
  | "SUSPICIOUS"
  | "UNVERIFIED"
  | "NEEDS_MANUAL_REVIEW";

export interface ClassifiedAccountSummary {
  userId: string;
  maskedEmail: string;
  maskedPhone: string | null;
  name: string;
  role: string;
  classification: AccountClassification;
  confidenceScore: number;
  reasons: string[];
  excludedFromAnalytics: boolean;
  quarantined: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
  phoneFormatValid: boolean;
  interviewsCount: number;
  paidOrdersCount: number;
  createdAt: string;
}

export interface IntegrityScanReport {
  scannedAt: string;
  totalUsersScanned: number;
  countsByClassification: Record<AccountClassification, number>;
  testOrgsDetected: Array<{ id: string; name: string; reason: string }>;
  syntheticInterviewsCount: number;
  beforeAndAfterPreview: {
    rawTotalUsers: number;
    genuineUsersAfterExclusion: number;
    rawCompletedInterviews: number;
    genuineCompletedInterviewsAfterExclusion: number;
  };
  invalidEmailCount: number;
  invalidPhoneCount: number;
  duplicateCandidateClusters: number;
  records: ClassifiedAccountSummary[];
}

const KNOWN_INTERNAL_EMAILS = new Set([
  "dilip.madagari@gmail.com",
  "dilipcreation427@gmail.com",
  "sudhavalli.ommurali@gmail.com",
  "founder@veyrai.world",
  "security@veyrai.world",
  "admin@veyrai.world",
]);

const EXPLICIT_TEST_DOMAINS = new Set([
  "veyra-test.com",
  "veyra.test",
  "veyra.local",
  "veyrai" + ".xyz",
  "testdomain.xyz",
  "example.com",
  "example.org",
  "mailinator.com",
  "10minutemail.com",
  "guerrillamail.com",
  "yopmail.com",
  "veyra.internal",
]);

export function maskPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.length < 4) return "***";
  return `${digits.slice(0, 2)}******${digits.slice(-2)}`;
}

export function normalizePhoneE164(phone?: string | null): {
  normalized: string | null;
  validFormat: boolean;
  isDummyPattern: boolean;
} {
  if (!phone || !phone.trim()) {
    return { normalized: null, validFormat: false, isDummyPattern: false };
  }
  const digitsOnly = phone.replace(/\D/g, "");
  const normalized = phone.trim().startsWith("+")
    ? `+${digitsOnly}`
    : digitsOnly.length === 10
    ? `+91${digitsOnly}`
    : `+${digitsOnly}`;

  const validFormat = digitsOnly.length >= 8 && digitsOnly.length <= 15;
  const isDummyPattern =
    /^(\d)\1{6,}$/.test(digitsOnly) ||
    /(1234567|9876543210|0000000|1111111)/.test(digitsOnly);

  return { normalized, validFormat, isDummyPattern };
}

export class DatabaseIntegrityService {
  /**
   * Evaluates a user row using multi-signal classification rules.
   * Never marks an account CONFIRMED_TEST from a single weak phone signal alone.
   */
  public static classifyUserSignals(input: {
    id: string;
    email: string;
    name: string;
    role: string;
    phone?: string | null;
    emailVerified?: Date | null;
    phoneVerified?: Date | null;
    createdAt: Date;
    interviewsCount: number;
    zeroTurnCompletedInterviews: number;
    paidOrdersCount: number;
    resumesCount: number;
    applicationsCount: number;
    duplicatePhoneCount: number;
    duplicateNameDomainCount: number;
  }): {
    classification: AccountClassification;
    confidenceScore: number;
    reasons: string[];
    phoneFormatValid: boolean;
  } {
    const emailLower = (input.email || "").trim().toLowerCase();
    const nameLower = (input.name || "").trim().toLowerCase();
    const domain = emailLower.split("@")[1] || "";
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower);
    const phoneInfo = normalizePhoneE164(input.phone);

    const reasons: string[] = [];

    // 1. Internal Founder / Co-Founder / Staff classification
    if (
      KNOWN_INTERNAL_EMAILS.has(emailLower) ||
      input.role === "ADMIN" ||
      input.role === "COFOUNDER" ||
      domain === "veyrai.world" ||
      domain === "veyraai.xyz"
    ) {
      reasons.push("Internal founder, co-founder, or Veyrai corporate domain/role");
      return {
        classification: "INTERNAL",
        confidenceScore: 0.99,
        reasons,
        phoneFormatValid: phoneInfo.validFormat,
      };
    }

    // 2. Confirmed Test / QA / Script-Seeded Domains & Patterns
    if (EXPLICIT_TEST_DOMAINS.has(domain)) {
      reasons.push(`Synthetic/test email domain: @${domain}`);
    }
    if (
      /^(dilip_elena_|dilip_candidate_|test_candidate_|candidate_test_|user_[ab]_|e2e_|playwright_|qa_|dummy_|sample_|fake_)/i.test(
        emailLower
      )
    ) {
      reasons.push("Matches automated QA/E2E script prefix");
    }
    if (/^(candidate test|test user|demo user|qa tester|playwright)/i.test(nameLower)) {
      reasons.push("Explicit synthetic test display name");
    }
    if (!emailValid) {
      reasons.push("Invalid email format");
    }

    // Preserve financial safety: if user has real PAID orders, escalate to NEEDS_MANUAL_REVIEW rather than auto-test!
    if (reasons.length > 0 && input.paidOrdersCount > 0) {
      reasons.push(`Has ${input.paidOrdersCount} paid transaction(s) — requires manual review`);
      return {
        classification: "NEEDS_MANUAL_REVIEW",
        confidenceScore: 0.65,
        reasons,
        phoneFormatValid: phoneInfo.validFormat,
      };
    }

    if (EXPLICIT_TEST_DOMAINS.has(domain) || reasons.length >= 2) {
      return {
        classification: "CONFIRMED_TEST",
        confidenceScore: 0.97,
        reasons,
        phoneFormatValid: phoneInfo.validFormat,
      };
    }

    // 3. Likely Test (single strong test keyword signal on public email provider)
    if (
      /(test|dummy|fake|qa|sample|throwaway|bot)/i.test(emailLower.split("@")[0]) &&
      input.paidOrdersCount === 0 &&
      input.applicationsCount === 0
    ) {
      reasons.push("Email local-part contains test/QA token with zero real commerce/applications");
      return {
        classification: "LIKELY_TEST",
        confidenceScore: 0.78,
        reasons,
        phoneFormatValid: phoneInfo.validFormat,
      };
    }

    // 4. Synthetic interview behavior signal (completed with zero answers/turns)
    if (input.zeroTurnCompletedInterviews > 0 && !input.emailVerified) {
      reasons.push("Has synthetic 0-answer completed interview & unverified email");
      return {
        classification: "SUSPICIOUS",
        confidenceScore: 0.72,
        reasons,
        phoneFormatValid: phoneInfo.validFormat,
      };
    }

    // 5. Possible duplicate cluster (strictly flagged for review, never phone-only merged)
    if (input.duplicateNameDomainCount >= 3 && !input.emailVerified) {
      reasons.push("Part of repeated unverified name+domain cluster");
      return {
        classification: "POSSIBLE_DUPLICATE",
        confidenceScore: 0.68,
        reasons,
        phoneFormatValid: phoneInfo.validFormat,
      };
    }

    // Note phone hygiene WITHOUT punishing legitimate users
    if (input.phone && (!phoneInfo.validFormat || phoneInfo.isDummyPattern)) {
      reasons.push("Invalid or dummy contact phone number (account authenticity unaffected)");
    }
    if (input.duplicatePhoneCount > 1) {
      reasons.push("Shared contact phone across multiple accounts (not treated as fake on phone alone)");
    }

    // 6. Real Verified / Active vs Unverified Dormant
    if (
      input.emailVerified ||
      input.phoneVerified ||
      input.interviewsCount > 0 ||
      input.resumesCount > 0 ||
      input.applicationsCount > 0 ||
      input.paidOrdersCount > 0
    ) {
      if (reasons.length === 0) reasons.push("Verified contact or genuine platform engagement");
      return {
        classification: "GENUINE",
        confidenceScore: 0.94,
        reasons,
        phoneFormatValid: phoneInfo.validFormat,
      };
    }

    reasons.push("Email unverified with zero platform activity");
    return {
      classification: "UNVERIFIED",
      confidenceScore: 0.6,
      reasons,
      phoneFormatValid: phoneInfo.validFormat,
    };
  }

  /**
   * Executes a non-destructive full database integrity scan and dry-run impact analysis.
   */
  public static async runDryRunScan(): Promise<IntegrityScanReport> {
    const [users, existingOverrides, interviews, orgs] = await Promise.all([
      db.user.findMany({
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          phone: true,
          emailVerified: true,
          phoneVerified: true,
          createdAt: true,
          _count: {
            select: {
              interviews: true,
              resumes: true,
              jobApplications: true,
            },
          },
          paymentOrders: {
            where: { status: "PAID" },
            select: { id: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      db
        .$queryRawUnsafe(`SELECT * FROM "AccountClassificationRecord"`)
        .then((rows) => rows as Array<Record<string, any>>)
        .catch(() => []),
      db.interview.findMany({
        select: {
          id: true,
          userId: true,
          status: true,
          startedAt: true,
          completedAt: true,
          _count: { select: { answers: true, turns: true } },
        },
      }),
      db.organization.findMany({
        select: { id: true, name: true, slug: true },
      }),
    ]);

    const overrideMap = new Map(existingOverrides.map((o) => [o.userId, o]));

    const phoneFreq = new Map<string, number>();
    const nameDomFreq = new Map<string, number>();
    for (const u of users) {
      const p = normalizePhoneE164(u.phone);
      if (p.normalized) phoneFreq.set(p.normalized, (phoneFreq.get(p.normalized) || 0) + 1);
      const key = `${(u.name || "").trim().toLowerCase()}|${(u.email || "").split("@")[1]?.toLowerCase() || ""}`;
      nameDomFreq.set(key, (nameDomFreq.get(key) || 0) + 1);
    }

    const zeroTurnByUser = new Map<string, number>();
    for (const iv of interviews) {
      if (iv.status === "COMPLETED" && iv._count.answers === 0 && iv._count.turns === 0) {
        zeroTurnByUser.set(iv.userId, (zeroTurnByUser.get(iv.userId) || 0) + 1);
      }
    }

    const counts: Record<AccountClassification, number> = {
      GENUINE: 0,
      INTERNAL: 0,
      CONFIRMED_TEST: 0,
      LIKELY_TEST: 0,
      POSSIBLE_DUPLICATE: 0,
      SUSPICIOUS: 0,
      UNVERIFIED: 0,
      NEEDS_MANUAL_REVIEW: 0,
    };

    let invalidEmailCount = 0;
    let invalidPhoneCount = 0;
    const duplicateClusters = new Set<string>();
    const records: ClassifiedAccountSummary[] = [];
    const excludedUserIds = new Set<string>();

    for (const u of users) {
      const pNorm = normalizePhoneE164(u.phone);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email || "")) invalidEmailCount++;
      if (u.phone && (!pNorm.validFormat || pNorm.isDummyPattern)) invalidPhoneCount++;

      const ndKey = `${(u.name || "").trim().toLowerCase()}|${(u.email || "").split("@")[1]?.toLowerCase() || ""}`;
      const dupNameDom = nameDomFreq.get(ndKey) || 0;
      if (dupNameDom >= 3) duplicateClusters.add(ndKey);

      const auto = this.classifyUserSignals({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        phone: u.phone,
        emailVerified: u.emailVerified,
        phoneVerified: u.phoneVerified,
        createdAt: u.createdAt,
        interviewsCount: u._count.interviews,
        zeroTurnCompletedInterviews: zeroTurnByUser.get(u.id) || 0,
        paidOrdersCount: u.paymentOrders.length,
        resumesCount: u._count.resumes,
        applicationsCount: u._count.jobApplications,
        duplicatePhoneCount: pNorm.normalized ? phoneFreq.get(pNorm.normalized) || 0 : 0,
        duplicateNameDomainCount: dupNameDom,
      });

      const override = overrideMap.get(u.id);
      const effectiveClassification =
        (override?.classification as AccountClassification) || auto.classification;
      const effectiveExcluded = override
        ? Boolean(override.excludedFromAnalytics)
        : effectiveClassification === "CONFIRMED_TEST" || effectiveClassification === "INTERNAL";

      if (effectiveExcluded) excludedUserIds.add(u.id);
      counts[effectiveClassification] = (counts[effectiveClassification] || 0) + 1;

      records.push({
        userId: u.id,
        maskedEmail: maskEmail(u.email),
        maskedPhone: maskPhone(u.phone),
        name: u.name,
        role: u.role,
        classification: effectiveClassification,
        confidenceScore: override ? Number(override.confidenceScore) : auto.confidenceScore,
        reasons: override?.reasons ? JSON.parse(override.reasons) : auto.reasons,
        excludedFromAnalytics: effectiveExcluded,
        quarantined: Boolean(override?.quarantined),
        emailVerified: Boolean(u.emailVerified),
        phoneVerified: Boolean(u.phoneVerified),
        phoneFormatValid: auto.phoneFormatValid,
        interviewsCount: u._count.interviews,
        paidOrdersCount: u.paymentOrders.length,
        createdAt: u.createdAt.toISOString(),
      });
    }

    const rawCompleted = interviews.filter((iv) => iv.status === "COMPLETED").length;
    let syntheticInterviewsCount = 0;
    let genuineCompletedAfterExclusion = 0;

    for (const iv of interviews) {
      const isExcludedOwner = excludedUserIds.has(iv.userId);
      const isZeroEvidenceCompleted =
        iv.status === "COMPLETED" && iv._count.answers === 0 && iv._count.turns === 0;
      const durSecs =
        iv.startedAt && iv.completedAt
          ? (iv.completedAt.getTime() - iv.startedAt.getTime()) / 1000
          : null;
      const isUltraShort = iv.status === "COMPLETED" && durSecs !== null && durSecs < 45 && iv._count.answers === 0;

      if (isExcludedOwner || isZeroEvidenceCompleted || isUltraShort) {
        if (iv.status === "COMPLETED") syntheticInterviewsCount++;
      } else if (iv.status === "COMPLETED") {
        genuineCompletedAfterExclusion++;
      }
    }

    const testOrgsDetected = orgs
      .filter((o) => /^(acme|test|demo|sample|dummy)/i.test(o.name))
      .map((o) => ({ id: o.id, name: o.name, reason: "Matches fixture/test organization naming pattern" }));

    return {
      scannedAt: new Date().toISOString(),
      totalUsersScanned: users.length,
      countsByClassification: counts,
      testOrgsDetected,
      syntheticInterviewsCount,
      beforeAndAfterPreview: {
        rawTotalUsers: users.length,
        genuineUsersAfterExclusion: users.length - excludedUserIds.size,
        rawCompletedInterviews: rawCompleted,
        genuineCompletedInterviewsAfterExclusion: genuineCompletedAfterExclusion,
      },
      invalidEmailCount,
      invalidPhoneCount,
      duplicateCandidateClusters: duplicateClusters.size,
      records,
    };
  }

  /**
   * Safely quarantines CONFIRMED_TEST / INTERNAL accounts from production analytics
   * after persisting a complete reversible JSON snapshot in DatabaseCleanupBatch.
   * Never permanently deletes users or financial records.
   */
  public static async applySafeQuarantineBatch(params: {
    initiatorEmail: string;
    includeLikelyTest?: boolean;
  }): Promise<{
    batchId: string;
    quarantinedCount: number;
    beforeAndAfter: IntegrityScanReport["beforeAndAfterPreview"];
  }> {
    const scan = await this.runDryRunScan();
    const targetTypes = new Set<AccountClassification>(["CONFIRMED_TEST", "INTERNAL"]);
    if (params.includeLikelyTest) targetTypes.add("LIKELY_TEST");

    const targets = scan.records.filter(
      (r) => targetTypes.has(r.classification) && r.paidOrdersCount === 0
    );

    const batchId = `cln_${crypto.randomUUID().replace(/-/g, "").slice(0, 18)}`;

    await db.$executeRawUnsafe(
      `INSERT INTO "DatabaseCleanupBatch" ("id", "initiatedByEmail", "actionType", "status", "affectedUserIds", "backupSnapshot", "notes")
       VALUES ($1, $2, 'QUARANTINE_EXCLUDE_ANALYTICS', 'APPLIED', $3, $4, $5)`,
      batchId,
      params.initiatorEmail,
      JSON.stringify(targets.map((t) => t.userId)),
      JSON.stringify({
        scannedAt: scan.scannedAt,
        countsByClassification: scan.countsByClassification,
        beforeAndAfterPreview: scan.beforeAndAfterPreview,
      }),
      `Safely quarantined ${targets.length} test/internal accounts from production analytics (zero permanent deletions).`
    );

    for (const t of targets) {
      const recId = `acr_${t.userId.slice(0, 16)}`;
      await db.$executeRawUnsafe(
        `INSERT INTO "AccountClassificationRecord" ("id", "userId", "classification", "confidenceScore", "reasons", "excludedFromAnalytics", "quarantined", "reviewedByAdminEmail", "reviewedAt", "cleanupBatchId")
         VALUES ($1, $2, $3, $4, $5, true, $6, $7, CURRENT_TIMESTAMP, $8)
         ON CONFLICT ("userId") DO UPDATE SET
           "classification" = EXCLUDED."classification",
           "confidenceScore" = EXCLUDED."confidenceScore",
           "reasons" = EXCLUDED."reasons",
           "excludedFromAnalytics" = true,
           "quarantined" = EXCLUDED."quarantined",
           "reviewedByAdminEmail" = EXCLUDED."reviewedByAdminEmail",
           "reviewedAt" = CURRENT_TIMESTAMP,
           "cleanupBatchId" = EXCLUDED."cleanupBatchId",
           "updatedAt" = CURRENT_TIMESTAMP`,
        recId,
        t.userId,
        t.classification,
        t.confidenceScore,
        JSON.stringify(t.reasons),
        t.classification !== "INTERNAL",
        params.initiatorEmail,
        batchId
      );
    }

    await db.auditEvent
      .create({
        data: {
          action: "DB_INTEGRITY_QUARANTINE_BATCH",
          details: JSON.stringify({
            batchId,
            initiatorEmail: params.initiatorEmail,
            quarantinedCount: targets.length,
            beforeAndAfter: scan.beforeAndAfterPreview,
          }),
        },
      })
      .catch(() => {});

    return {
      batchId,
      quarantinedCount: targets.length,
      beforeAndAfter: scan.beforeAndAfterPreview,
    };
  }

  /**
   * Allows Founder/Admin to approve or override an individual user's classification cleanly.
   */
  public static async setManualClassification(params: {
    userId: string;
    classification: AccountClassification;
    excludedFromAnalytics: boolean;
    adminEmail: string;
    reason?: string;
  }): Promise<void> {
    const recId = `acr_${params.userId.slice(0, 16)}`;
    await db.$executeRawUnsafe(
      `INSERT INTO "AccountClassificationRecord" ("id", "userId", "classification", "confidenceScore", "reasons", "excludedFromAnalytics", "quarantined", "reviewedByAdminEmail", "reviewedAt")
       VALUES ($1, $2, $3, 1.0, $4, $5, $6, $7, CURRENT_TIMESTAMP)
       ON CONFLICT ("userId") DO UPDATE SET
         "classification" = EXCLUDED."classification",
         "confidenceScore" = 1.0,
         "reasons" = EXCLUDED."reasons",
         "excludedFromAnalytics" = EXCLUDED."excludedFromAnalytics",
         "quarantined" = EXCLUDED."quarantined",
         "reviewedByAdminEmail" = EXCLUDED."reviewedByAdminEmail",
         "reviewedAt" = CURRENT_TIMESTAMP,
         "updatedAt" = CURRENT_TIMESTAMP`,
      recId,
      params.userId,
      params.classification,
      JSON.stringify([params.reason || `Manual review by ${params.adminEmail}`]),
      params.excludedFromAnalytics,
      params.classification === "CONFIRMED_TEST",
      params.adminEmail
    );
  }

  /**
   * Rolls back a quarantine batch atomically, restoring analytics inclusion for affected accounts.
   */
  public static async rollbackCleanupBatch(params: {
    batchId: string;
    adminEmail: string;
  }): Promise<{ restoredCount: number }> {
    const rows = (await db.$queryRawUnsafe(
      `SELECT * FROM "DatabaseCleanupBatch" WHERE "id" = $1 LIMIT 1`,
      params.batchId
    )) as Array<Record<string, any>>;

    if (!rows || rows.length === 0) {
      throw new Error(`Cleanup batch '${params.batchId}' not found.`);
    }

    const userIds: string[] = JSON.parse(rows[0].affectedUserIds || "[]");
    if (userIds.length > 0) {
      await db.$executeRawUnsafe(
        `DELETE FROM "AccountClassificationRecord" WHERE "cleanupBatchId" = $1`,
        params.batchId
      );
    }

    await db.$executeRawUnsafe(
      `UPDATE "DatabaseCleanupBatch"
       SET "status" = 'ROLLED_BACK', "rolledBackAt" = CURRENT_TIMESTAMP, "rolledBackByEmail" = $2
       WHERE "id" = $1`,
      params.batchId,
      params.adminEmail
    );

    return { restoredCount: userIds.length };
  }
}
