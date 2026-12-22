export type QuotaAlertLevel = "OK" | "WARNING_75" | "WARNING_90" | "LIMIT_REACHED_100";

export interface TenantQuotaEvaluation {
  monthKey: string;
  interviewsCreated: number;
  monthlyInterviewLimit: number;
  utilizationPct: number;
  alertLevel: QuotaAlertLevel;
  softWarningMessage: string | null;
  blocked: boolean;
  aiRequestsCount: number;
  aiTokensTotal: number;
  voiceSeconds: number;
  sttSeconds: number;
  ttsSeconds: number;
  codingExecutionsCount: number;
  codingExecutionSeconds: number;
  storageBytesUsed: number;
  storageLimitBytes: number;
}

export function evaluateQuotaAlertLevel(used: number, limit: number): {
  utilizationPct: number;
  alertLevel: QuotaAlertLevel;
  softWarningMessage: string | null;
  blocked: boolean;
} {
  const safeLimit = Math.max(1, Number(limit || 50));
  const safeUsed = Math.max(0, Number(used || 0));
  const pct = Math.min(999, Math.round((safeUsed / safeLimit) * 100));

  if (safeUsed >= safeLimit) {
    return {
      utilizationPct: pct,
      alertLevel: "LIMIT_REACHED_100",
      softWarningMessage: `Monthly assessment allowance reached (${safeUsed}/${safeLimit}). Upgrade quota or adjust plan.`,
      blocked: true,
    };
  }
  if (pct >= 90) {
    return {
      utilizationPct: pct,
      alertLevel: "WARNING_90",
      softWarningMessage: `Approaching monthly quota (${safeUsed}/${safeLimit} — ${pct}%). Review usage or request expansion.`,
      blocked: false,
    };
  }
  if (pct >= 75) {
    return {
      utilizationPct: pct,
      alertLevel: "WARNING_75",
      softWarningMessage: `Usage notice: ${pct}% of monthly assessment allowance consumed (${safeUsed}/${safeLimit}).`,
      blocked: false,
    };
  }
  return {
    utilizationPct: pct,
    alertLevel: "OK",
    softWarningMessage: null,
    blocked: false,
  };
}

export function evaluateStorageUsage(storageBytesUsed: number, storageLimitMb: number) {
  const limitBytes = Math.max(64, Number(storageLimitMb || 512)) * 1024 * 1024;
  const pct = Math.round((Math.max(0, storageBytesUsed) / limitBytes) * 100);
  return {
    storageBytesUsed: Math.max(0, storageBytesUsed),
    storageLimitBytes: limitBytes,
    storageUtilizationPct: pct,
    storageExceeded: storageBytesUsed >= limitBytes,
  };
}

export async function incrementOrganizationMetering(
  sql: any,
  params: {
    id: string;
    orgId: string;
    monthKey: string;
    interviewsCreatedDelta?: number;
    interviewsCompletedDelta?: number;
    aiRequestsDelta?: number;
    aiTokensDelta?: number;
    voiceSecondsDelta?: number;
    sttSecondsDelta?: number;
    ttsSecondsDelta?: number;
    codingRunsDelta?: number;
    codingSecondsDelta?: number;
    storageBytesDelta?: number;
  }
): Promise<void> {
  if (!sql || !params.orgId) return;
  await sql(
    `INSERT INTO "OrganizationUsageMonthly"
     ("id", "orgId", "monthKey", "interviewsCreated", "interviewsCompleted", "aiRequestsCount", "aiTokensTotal", "voiceSeconds", "sttSeconds", "ttsSeconds", "codingExecutionsCount", "codingExecutionSeconds", "storageBytesUsed", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
     ON CONFLICT ("orgId", "monthKey") DO UPDATE SET
       "interviewsCreated" = "OrganizationUsageMonthly"."interviewsCreated" + EXCLUDED."interviewsCreated",
       "interviewsCompleted" = "OrganizationUsageMonthly"."interviewsCompleted" + EXCLUDED."interviewsCompleted",
       "aiRequestsCount" = "OrganizationUsageMonthly"."aiRequestsCount" + EXCLUDED."aiRequestsCount",
       "aiTokensTotal" = "OrganizationUsageMonthly"."aiTokensTotal" + EXCLUDED."aiTokensTotal",
       "voiceSeconds" = "OrganizationUsageMonthly"."voiceSeconds" + EXCLUDED."voiceSeconds",
       "sttSeconds" = "OrganizationUsageMonthly"."sttSeconds" + EXCLUDED."sttSeconds",
       "ttsSeconds" = "OrganizationUsageMonthly"."ttsSeconds" + EXCLUDED."ttsSeconds",
       "codingExecutionsCount" = "OrganizationUsageMonthly"."codingExecutionsCount" + EXCLUDED."codingExecutionsCount",
       "codingExecutionSeconds" = "OrganizationUsageMonthly"."codingExecutionSeconds" + EXCLUDED."codingExecutionSeconds",
       "storageBytesUsed" = GREATEST(0, "OrganizationUsageMonthly"."storageBytesUsed" + EXCLUDED."storageBytesUsed"),
       "updatedAt" = NOW()`,
    [
      params.id,
      params.orgId,
      params.monthKey,
      params.interviewsCreatedDelta || 0,
      params.interviewsCompletedDelta || 0,
      params.aiRequestsDelta || 0,
      params.aiTokensDelta || 0,
      params.voiceSecondsDelta || 0,
      params.sttSecondsDelta || 0,
      params.ttsSecondsDelta || 0,
      params.codingRunsDelta || 0,
      params.codingSecondsDelta || 0,
      params.storageBytesDelta || 0,
    ]
  );
}
