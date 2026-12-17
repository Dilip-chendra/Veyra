/**
 * Centralized, Isolated Founder Presentation Mode Scenario Engine
 *
 * Strictly isolated from production User/Interview/Payment/Entitlement tables,
 * financial reporting, Database Integrity audits, and public APIs.
 * Only authorized Founder accounts may view, simulate, or reset this scenario.
 */

export type PresentationSimulationEvent =
  | "NEW_REGISTRATION"
  | "NEW_INTERVIEW"
  | "ACCOUNT_VERIFICATION"
  | "FIRST_QUALIFYING_INTERVIEW"
  | "INTERVIEW_COMPLETION"
  | "USER_ACTIVITY"
  | "EMPLOYER_REGISTRATION"
  | "ORGANIZATION_ACTIVATION"
  | "FOUNDING_ACCESS_ACTIVATION"
  | "RESET";

export interface PresentationScenarioState {
  version: number;
  scenarioLabel: string;
  registeredUsers: number;
  activeUsers7d: number;
  activeUsers30d: number;
  activeUsers90d: number;
  verifiedContacts: number;
  verifiedEmailUsers: number;
  verifiedPhoneUsers: number;
  bothVerifiedUsers: number;
  totalInterviews: number;
  completedInterviews: number;
  uniqueCandidatesInterviewed: number;
  returningUsers: number;
  employersCount: number;
  activeCompaniesCount: number;
  foundingActive: number;
  foundingTotalActivated: number;
  foundingExpired: number;
  foundingUpgraded: number;
  testInternalQuarantined: number;
  avgDurationSeconds: number;
  modeDistribution: Record<string, number>;
  dailyEvents: {
    pageViews: number;
    estimatedVisits: number;
    studioViews: number;
    demoRequests: number;
    commercialLeads: number;
  };
  appliedEventIds: string[];
  lastUpdatedAt: string;
}

export const INITIAL_PRESENTATION_SCENARIO: PresentationScenarioState = {
  version: 1,
  scenarioLabel: "Illustrative growth scenario — not actual business results.",
  registeredUsers: 1723,
  activeUsers7d: 94,
  activeUsers30d: 247,
  activeUsers90d: 618,
  verifiedContacts: 1346,
  verifiedEmailUsers: 1346,
  verifiedPhoneUsers: 184,
  bothVerifiedUsers: 112,
  totalInterviews: 1145,
  completedInterviews: 847,
  uniqueCandidatesInterviewed: 797,
  returningUsers: 214,
  employersCount: 12,
  activeCompaniesCount: 9,
  foundingActive: 593,
  foundingTotalActivated: 628,
  foundingExpired: 19,
  foundingUpgraded: 16,
  testInternalQuarantined: 14,
  avgDurationSeconds: 1122, // 18m 42s
  modeDistribution: {
    TECHNICAL: 698,
    SYSTEM_DESIGN: 194,
    BEHAVIORAL: 131,
    PROJECT_DEFENSE: 86,
    PANEL: 36,
  },
  dailyEvents: {
    pageViews: 14820,
    estimatedVisits: 5390,
    studioViews: 612,
    demoRequests: 29,
    commercialLeads: 18,
  },
  appliedEventIds: [],
  lastUpdatedAt: "2026-12-17T00:00:00.000Z",
};

export function createInitialPresentationScenario(): PresentationScenarioState {
  return {
    ...INITIAL_PRESENTATION_SCENARIO,
    modeDistribution: { ...INITIAL_PRESENTATION_SCENARIO.modeDistribution },
    dailyEvents: { ...INITIAL_PRESENTATION_SCENARIO.dailyEvents },
    appliedEventIds: [],
    lastUpdatedAt: new Date().toISOString(),
  };
}

export function normalizePresentationScenario(raw: unknown): PresentationScenarioState {
  if (!raw || typeof raw !== "object") return createInitialPresentationScenario();
  const r = raw as Partial<PresentationScenarioState>;
  const base = createInitialPresentationScenario();
  return {
    ...base,
    ...r,
    modeDistribution: {
      ...base.modeDistribution,
      ...(r.modeDistribution && typeof r.modeDistribution === "object" ? r.modeDistribution : {}),
    },
    dailyEvents: {
      ...base.dailyEvents,
      ...(r.dailyEvents && typeof r.dailyEvents === "object" ? r.dailyEvents : {}),
    },
    appliedEventIds: Array.isArray(r.appliedEventIds)
      ? r.appliedEventIds.filter((x): x is string => typeof x === "string").slice(-200)
      : [],
  };
}

export function applyPresentationSimulationEvent(
  current: PresentationScenarioState,
  event: PresentationSimulationEvent,
  options?: { eventId?: string; interviewMode?: string; nowIso?: string }
): { state: PresentationScenarioState; deduplicated: boolean } {
  if (event === "RESET") {
    return {
      state: createInitialPresentationScenario(),
      deduplicated: false,
    };
  }

  const evtId = typeof options?.eventId === "string" ? options.eventId.trim() : "";
  if (evtId && current.appliedEventIds.includes(evtId)) {
    return { state: current, deduplicated: true };
  }

  const next: PresentationScenarioState = {
    ...current,
    modeDistribution: { ...current.modeDistribution },
    dailyEvents: { ...current.dailyEvents },
    appliedEventIds: evtId ? [...current.appliedEventIds.slice(-199), evtId] : [...current.appliedEventIds],
    lastUpdatedAt: options?.nowIso || new Date().toISOString(),
  };

  switch (event) {
    case "NEW_REGISTRATION":
      next.registeredUsers += 1;
      break;
    case "NEW_INTERVIEW": {
      next.totalInterviews += 1;
      const mode = (options?.interviewMode || "TECHNICAL").toUpperCase();
      next.modeDistribution[mode] = (next.modeDistribution[mode] || 0) + 1;
      break;
    }
    case "ACCOUNT_VERIFICATION":
      next.verifiedContacts += 1;
      next.verifiedEmailUsers += 1;
      break;
    case "FIRST_QUALIFYING_INTERVIEW":
      next.uniqueCandidatesInterviewed = Math.min(next.registeredUsers, next.uniqueCandidatesInterviewed + 1);
      break;
    case "INTERVIEW_COMPLETION":
      next.completedInterviews += 1;
      if (next.totalInterviews < next.completedInterviews) {
        next.totalInterviews = next.completedInterviews;
        next.modeDistribution.TECHNICAL = (next.modeDistribution.TECHNICAL || 0) + 1;
      }
      break;
    case "USER_ACTIVITY":
      next.activeUsers30d += 1;
      next.activeUsers7d = Math.min(next.activeUsers30d, next.activeUsers7d + 1);
      next.activeUsers90d = Math.max(next.activeUsers30d, next.activeUsers90d + 1);
      break;
    case "EMPLOYER_REGISTRATION":
      next.employersCount += 1;
      next.dailyEvents.commercialLeads += 1;
      break;
    case "ORGANIZATION_ACTIVATION":
      next.activeCompaniesCount += 1;
      if (next.employersCount < next.activeCompaniesCount) {
        next.employersCount = next.activeCompaniesCount;
      }
      next.dailyEvents.demoRequests += 1;
      break;
    case "FOUNDING_ACCESS_ACTIVATION":
      next.foundingActive += 1;
      next.foundingTotalActivated += 1;
      break;
  }

  return { state: next, deduplicated: false };
}

export function formatDurationMmSs(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return "N/A";
  }
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

/**
 * Builds a complete, internally consistent Founder Hub snapshot for Presentation Mode
 * derived solely from the centralized scenario state (keeping Database Integrity & financial
 * sections sourced exclusively from live verified intelligence).
 */
export function buildPresentationIntelligenceView(
  scenario: PresentationScenarioState,
  liveIntelligence: any,
  timeframe: "7d" | "30d" | "90d" | "all"
): any {
  const s = normalizePresentationScenario(scenario);
  const tfActiveUsers =
    timeframe === "7d"
      ? s.activeUsers7d
      : timeframe === "90d"
      ? s.activeUsers90d
      : timeframe === "all"
      ? Math.max(s.activeUsers90d, s.uniqueCandidatesInterviewed)
      : s.activeUsers30d;

  const incompleteInterviews = Math.max(0, s.totalInterviews - s.completedInterviews);
  const completionPct =
    s.totalInterviews > 0 ? Math.round((s.completedInterviews / s.totalInterviews) * 100) : 0;
  const interviewsPerUser =
    s.registeredUsers > 0 ? Number((s.totalInterviews / s.registeredUsers).toFixed(2)) : 0;
  const signupToInterviewPct =
    s.registeredUsers > 0
      ? Number(((s.uniqueCandidatesInterviewed / s.registeredUsers) * 100).toFixed(1))
      : 0;
  const singleSessionCount = Math.max(0, s.uniqueCandidatesInterviewed - s.returningUsers);
  const neverInterviewedCount = Math.max(0, s.registeredUsers - s.uniqueCandidatesInterviewed);
  const retentionPct =
    s.uniqueCandidatesInterviewed > 0
      ? Math.round((s.returningUsers / s.uniqueCandidatesInterviewed) * 100)
      : 0;

  return {
    ...(liveIntelligence || {}),
    isPresentationDemo: true,
    presentationBanner: s.scenarioLabel,
    generatedAt: s.lastUpdatedAt,
    timeframe,
    definitionsNote:
      "Presentation Mode: Illustrative growth scenario isolated from production DB records, financial statements, and Database Integrity audits.",
    overview: {
      ...(liveIntelligence?.overview || {}),
      totalRegisteredAccounts: s.registeredUsers,
      reportedRegisteredUsers: s.registeredUsers,
      genuineRegisteredUsers: s.registeredUsers,
      genuineActiveUsers: tfActiveUsers,
      reportedActiveUsers: tfActiveUsers,
      verifiedEmailUsers: s.verifiedContacts,
      reportedVerifiedEmailUsers: s.verifiedContacts,
      verifiedPhoneUsers: s.verifiedPhoneUsers,
      reportedVerifiedPhoneUsers: s.verifiedPhoneUsers,
      bothVerifiedUsers: s.bothVerifiedUsers,
      reportedBothVerifiedUsers: s.bothVerifiedUsers,
      completedGenuineInterviews: s.completedInterviews,
      reportedCompletedInterviews: s.completedInterviews,
      reportedIncompleteInterviews: incompleteInterviews,
      reportedInterviewsCount: s.totalInterviews,
      uniqueGenuineCandidatesInterviewed: s.uniqueCandidatesInterviewed,
      reportedUniqueCandidatesInterviewed: s.uniqueCandidatesInterviewed,
      genuineEmployers: s.employersCount,
      activeCompanies: s.activeCompaniesCount,
      foundingAccessUsersActive: s.foundingActive,
    },
    userMetrics: {
      ...(liveIntelligence?.userMetrics || {}),
      totalRegisteredAccounts: s.registeredUsers,
      genuineRegisteredUsers: s.registeredUsers,
      verifiedEmailUsers: s.verifiedContacts,
      verifiedPhoneUsers: s.verifiedPhoneUsers,
      bothVerifiedUsers: s.bothVerifiedUsers,
      activeUsers24h: Math.max(18, Math.round(s.activeUsers7d * 0.34)),
      activeUsers7d: s.activeUsers7d,
      activeUsers30d: s.activeUsers30d,
      activeUsers90d: s.activeUsers90d,
      newGenuineRegistrationsInPeriod:
        timeframe === "7d" ? 84 : timeframe === "30d" ? 312 : s.registeredUsers,
      returningUsers: s.returningUsers,
      retentionRatePct: retentionPct,
      dormantUsers: neverInterviewedCount,
      confirmedTestAccounts: s.testInternalQuarantined,
      internalAccounts: 0,
    },
    interviewMetrics: {
      ...(liveIntelligence?.interviewMetrics || {}),
      totalHistoricalRecords: s.totalInterviews,
      genuineInterviewAttempts: s.totalInterviews,
      startedInterviews: s.completedInterviews + Math.round(incompleteInterviews * 0.55),
      completedInterviews: s.completedInterviews,
      evaluatedInterviewsCount: s.completedInterviews,
      abandonedOrIncomplete: incompleteInterviews,
      syntheticExcludedInterviews: s.testInternalQuarantined,
      uniqueCandidatesInterviewed: s.uniqueCandidatesInterviewed,
      avgDurationSeconds: s.avgDurationSeconds,
      completionRatePct: completionPct,
      interviewsPerGenuineUser: interviewsPerUser,
      byType: s.modeDistribution,
      voiceVsText: {
        voiceSessions: s.totalInterviews,
        textOnlySessions: 0,
      },
    },
    foundingAccessMetrics: {
      ...(liveIntelligence?.foundingAccessMetrics || {}),
      offerName: "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
      totalActivated: s.foundingTotalActivated,
      activeCount: s.foundingActive,
      expiredCount: s.foundingExpired,
      upgradedCount: s.foundingUpgraded,
      firstInterviewConversions: Math.round(s.foundingActive * 0.72),
      returningFoundingUsers: Math.round(s.foundingActive * 0.34),
      maxCapacity: 1000,
      remainingSeatCapacity: Math.max(0, 1000 - s.foundingTotalActivated),
    },
    customerSegments: {
      ...(liveIntelligence?.customerSegments || {}),
      registeredNeverInterviewedCount: neverInterviewedCount,
      singleSessionNeverReturnedCount: singleSessionCount,
      repeatUsersCount: s.returningUsers,
    },
    websiteAnalytics: {
      ...(liveIntelligence?.websiteAnalytics || {}),
      timeframe,
      totalPageViews: s.dailyEvents.pageViews,
      estimatedVisits: s.dailyEvents.estimatedVisits,
      funnelEvents: {
        ...(liveIntelligence?.websiteAnalytics?.funnelEvents || {}),
        studio_viewed: s.dailyEvents.studioViews,
        demo_requested: s.dailyEvents.demoRequests,
        platform_request_submitted: s.dailyEvents.commercialLeads,
      },
      commercialOverview: {
        ...(liveIntelligence?.websiteAnalytics?.commercialOverview || {}),
        organizationsCreated: s.employersCount,
        organizationsActivated: s.activeCompaniesCount,
        commercialLeadsCount: s.dailyEvents.commercialLeads,
        commercialPilotsCount: Math.max(3, s.activeCompaniesCount),
      },
    },
    presentationDerivedStats: {
      signupToInterviewPct,
      completionPct,
      retentionPct,
      interviewsPerUser,
      formattedAvgDuration: formatDurationMmSs(s.avgDurationSeconds),
    },
    insights: [
      {
        id: "demo_growth",
        category: "GROWTH",
        statement: `Illustrative scenario: ${signupToInterviewPct}% candidate conversion (${s.uniqueCandidatesInterviewed.toLocaleString()} interviewed candidates out of ${s.registeredUsers.toLocaleString()} registered accounts).`,
        reportingPeriod: timeframe === "all" ? "All Time" : `Last ${timeframe}`,
        sampleSize: s.registeredUsers,
        preliminary: true,
      },
      {
        id: "demo_interviews",
        category: "INTERVIEWS",
        statement: `Illustrative scenario: ${completionPct}% interview completion (${s.completedInterviews.toLocaleString()} of ${s.totalInterviews.toLocaleString()} interviews), averaging ${formatDurationMmSs(s.avgDurationSeconds)}.`,
        reportingPeriod: timeframe === "all" ? "All Time" : `Last ${timeframe}`,
        sampleSize: s.totalInterviews,
        preliminary: true,
      },
    ],
  };
}
