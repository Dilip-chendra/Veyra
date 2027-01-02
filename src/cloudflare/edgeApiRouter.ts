import { handleAdminInfrastructureGet, handleAdminInfrastructurePost } from "./edgeDbInfrastructure.ts";
import {
  handleGithubAnalyzePost,
  handleGithubReposGet,
  handleJobDescriptionAnalyzeEdgePost,
  handleResumeDetailEdgeGetOrDelete,
  handleResumeUploadEdgePost,
} from "./edgeGithubAndResume.ts";
export { runDomainProjectionSchedule } from "./edgeDomainProjections.ts";
import { getEdgeMongoStatusSummary } from "./edgeMongoOutbox.ts";
import { AIProviderRegistry } from "../lib/ai/providerRegistry.ts";
import {
  sanitizeClientBeaconDimension,
  resolveAnalyticsGeoPolicy,
  getUtcDateKey,
} from "../lib/services/siteAnalyticsHelpers.ts";
import {
  SITE_BASE_URL,
  STATIC_CONTENT_LASTMOD,
  STATIC_TOOL_PAGES,
  getPageSitemapEntries,
  getBlogSitemapEntries,
  renderUrlSetXml,
  renderSitemapIndexXml,
  type SitemapEntry,
} from "../lib/seo/sitemapCore.ts";
import {
  getAuthoritySnapshotSync,
  getDomainMetricsSnapshot,
  getIsolatedAnalyticsSql,
} from "./edgeDbRouter.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  SESSION_COOKIE,
  PRIVATE_NO_STORE_HEADERS,
  generateId,
  getSql,
  getCookie,
  jsonResponse,
} from "./edgeShared.ts";
import {
  verifyEdgeSession,
  clearAllEdgeSessionCache,
  handleSessionGet,
  handleLogoutPost,
  handleSessionsGet,
  handleSessionsDelete,
  handleOAuthInit,
  handleOAuthCallback,
  handleEmailOtpRequest,
  handleEmailOtpVerify,
  handleEdgeForgotPasswordPost,
  handleEdgeRecoveryVerifyPost,
  handleEdgeAccountRecoveryRequestPost,
  handleEdgePasswordRouteGuard,
} from "./edgeAuth.ts";
import {
  clearJobsEdgeCaches,
  handleCompanyLogoGet,
  handleJobsListApiGet,
  handleJobDetailApiGet,
  handleJobSavePost,
  handleJobViewOrClickPost,
  handleStudentJobsGet,
  handleJobsPortalHtmlGet,
  handleJobDetailHtmlGet,
  handleAdminJobsListGet,
  handleAdminJobsMetadataGet,
  handleAdminJobsAnalyticsGet,
  handleAdminJobsSubmissionsGet,
  handleAdminJobsReportsGet,
} from "./edgeJobs.ts";
import {
  handleInterviewReportShareGet,
  handleInterviewReportSharePost,
  handleInterviewReportShareDelete,
  handlePublicReportSharedGet,
  handlePublicVerifyReportHtmlGet,
} from "./edgeReportSharing.ts";
import {
  handleAuthenticatedShellGet,
  handleInterviewsListGet,
  handleInterviewReportDataGet,
  handleProfileGet,
  handleProfilePost,
  handlePaymentsHistoryGet,
  handleReferralsStudentGet,
  handleCreateOrderEdgePost,
  handleVerifyPaymentEdgePost,
  handleBillingEntitlementsGet,
  handleRazorpayWebhookEdgePost,
} from "./edgeWorkspace.ts";
import {
  handleAdminDemosGet,
  handleAdminDemosPatch,
  handleAdminDemosPost,
  handleAdminOrganisationPatch,
  handleAdminOrganisationsGet,
  handleAdminOrgRequestDecisionPost,
  handleAdminOrgRequestsGet,
  handleAdminPipelineGet,
  handleAdminPipelinePatch,
  handleAdminPipelinePost,
  handleOrgBrandingPatch,
  handleOrgFeaturesPatch,
  handleOrgInvitationAcceptPost,
  handleOrgInvitationsBulkPost,
  handleOrgInvitationsDelete,
  handleOrgInvitationsPatch,
  handleOrgInvitationsPost,
  handleOrgMembersEdgeGet,
  handleOrgMembersEdgePatch,
  handleOrgOnboardingPatch,
  handleOrgRequestsPost,
  handleOrgSwitchEdgePost,
  handleOrgWorkspaceGet,
  handlePublicDemoHtmlGet,
  clearDemoEdgeCaches,
  handlePublicDemoTokenGet,
  handlePublicOrgPortalGet,
  handlePublicOrgPortalHtmlGet,
} from "./edgeTenant.ts";
import {
  handleInterviewLiveShellGet,
  handleInterviewLiveDataGet,
  handleInterviewCreatePost,
  handleInterviewStartPost,
  handleInterviewTurnPost,
  handleInterviewRoundPost,
  handleInterviewAgentToolPost,
  handleInterviewCompletePost,
  handleInterviewEvaluatePost,
  handleInterviewIntegrityEventPost,
  handleInterviewSwitchInterviewerPost,
  handleAssessmentAdjudicateEdgePost,
} from "./edgeInterviews.ts";
import {
  handleCartesiaTtsPost,
  handleCartesiaSttToken,
  handleCartesiaAgentSessionPost,
  handleCartesiaAgentWebhookPost,
  handleCartesiaCallRedactPost,
  handleCartesiaHealthGet,
  handleCodeExecutePost,
} from "./edgeVoice.ts";
import {
  handleAdminIntelligenceEdgeGet,
  handleAdminPresentationEdgeGet,
  handleAdminPresentationEdgePost,
  handleBillingInvoicesEdgeGet,
  handleBillingOverviewEdgeGet,
  handleBillingProvidersGet,
  handleDodoCheckoutEdgePost,
  handleDodoReconcileEdgePost,
  handleDodoRefundEdgePost,
  handleDodoSubscriptionEdgePost,
  handleDodoWebhookEdgePost,
  handleOrgBillingEdgeGet,
} from "./edgeDodo.ts";
import {
  handleResumeIntelligenceListGet,
  handleResumeIntelligenceUploadPost,
  handleResumeIntelligenceDetailGet,
  handleResumeIntelligenceDelete,
  handleResumeIntelligenceAnalyzePost,
  handleResumeIntelligenceVersionsPost,
  handleResumeIntelligenceExportPost,
  handleResumeAdvisorPost,
  handleResumeAdvisorPatch,
} from "./edgeResumeIntelligence.ts";
import {
  handleOrgResumeAnalyticsGet,
  handleAdminAiControlGet,
  handleAdminAiControlPatch,
  handleOrgPartnerKeysGet,
  handleOrgPartnerKeysPost,
  handlePartnerV1ResumeAnalyzePost,
  handlePartnerV1UsageGet,
} from "./edgePartnerAndAdminAi.ts";
import {
  handleAdminPartnerStudioOverviewGet,
  handleAdminPartnerStudioProvisionPost,
  handleAdminPartnerStudioTemplatesPost,
  handleAdminPartnerStudioLifecyclePatch,
  handleAdminPartnerStudioEmailDraftsPost,
  handleAdminPartnerStudioFreePlanGetOrPatch,
  handleOrgSelfRegisterConfigGet,
  handleOrgSelfRegisterPost,
  handleOrgLaunchPost,
  handleOrgPartnerStudioGet,
  handleOrgAssessmentsPost,
  handleOrgCohortsAndCsvPost,
  handleOrgWebhooksPost,
  handlePartnerV1CapabilitiesGet,
  handlePartnerV1Learners,
  handlePartnerV1Cohorts,
  handlePartnerV1AssessmentTemplates,
  handlePartnerV1AssessmentsOrLaunch,
  handlePartnerV1ResultsGet,
  handlePartnerV1Webhooks,
  handlePartnerV1OpenApiOrPackageGet,
  handlePublicPortalLaunch,
} from "./edgePartnerStudio.ts";
import {
  handleAdminDeltaAnalyticsGet,
  handleAdminDeltaAnalyticsPost,
  handleDeltaCredentialCreatePost,
  handleDeltaPassportGet,
  handleDeltaSessionChallengePost,
  handleDeltaSessionGet,
  handleDeltaSessionSubmitPost,
  handleDeltaSharePost,
  handleDeltaShareRevokeDelete,
  handleDeltaSharedTokenGet,
  handleDeltaTaxonomyGet,
  handleOrgDeltaEvidenceReviewPost,
  handleOrgDeltaGet,
  handleOrgDeltaPlanPost,
  handleOrgDeltaRequirementsPost,
  handlePartnerV1DeltaConsentPost,
  handlePartnerV1DeltaCredentialVerifyGet,
  handlePartnerV1DeltaEvidenceGet,
  handlePartnerV1DeltaPlanApprovePost,
  handlePartnerV1DeltaPlanPost,
  handlePartnerV1DeltaRequirementsPost,
  handlePartnerV1DeltaSessionCreatePost,
  handlePartnerV1DeltaSessionGet,
} from "./edgeDelta.ts";
import {
  handleIntelligenceFlagsGet,
  handleRecallProfileGet,
  handleRecallSyncPost,
  handleRecallDrillPost,
  handleRecallPrivacyPatch,
  handleShiftScenariosGetOrPost,
  handleShiftScenarioRespondPost,
  handleForkExperimentsGetOrPost,
  handlePartnerV1IntelligenceGet,
} from "./edgeIntelligenceSuites.ts";
import {
  handleWorkforceStudioGet,
  handleWorkforceWorkflowSavePost,
  handleWorkforceRunPost,
  handleWorkforceApprovalDecisionPost,
  handleWorkforceInteractPost,
  handleWorkforceForkPost,
  handleWorkforceSubmitPost,
  handleWorkforceRunByIdGet,
  handlePartnerV1WorkforceGet,
  handlePartnerV1WorkforceForkPost,
} from "./edgeWorkforceStudio.ts";

export type { EdgeEnv, EdgeExecutionContext };

const HEALTH_CACHE_TTL_MS = 5_000;
let cachedHealthState: { expiresAt: number; payload: any; isHealthy: boolean } | null = null;
let healthInflight: Promise<{ payload: any; isHealthy: boolean }> | null = null;

const PUBLIC_METRICS_TTL_MS = 60_000;
let cachedPublicMetrics: { expiresAt: number; payload: any } | null = null;
let publicMetricsInflight: Promise<any> | null = null;

const FOUNDING_OFFER_TTL_MS = 60_000;
let cachedFoundingOffer: { expiresAt: number; payload: any; anonJson: string } | null = null;
let foundingOfferInflight: Promise<{ expiresAt: number; payload: any; anonJson: string }> | null = null;
const userFoundingStatusCache = new Map<string, { expiresAt: number; payloadJson: string }>();

const SITEMAP_CACHE_TTL_MS = 300_000;
const XML_CACHE_HEADERS: Record<string, string> = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
};
const cachedSitemaps = new Map<string, { expiresAt: number; xml: string }>();

function handleCapabilities(env: EdgeEnv): Response {
  const hasCartesia = Boolean(env.CARTESIA_API_KEY);
  const marcusVoiceId = env.CARTESIA_MARCUS_VOICE_ID ?? "c0f43c66-9f21-4034-b485-8f1d3340d759";
  const elenaVoiceId = env.CARTESIA_ELENA_VOICE_ID ?? "0ee8beaa-db49-4024-940d-c7ea09b590b3";

  return jsonResponse(
    {
      status: "HEALTHY",
      timestamp: new Date().toISOString(),
      runtime: "Cloudflare Workers (Edge Fast-Path)",
      engines: {
        avatar: {
          active: "STATIC_HUMAN_PHOTO",
          description: "Professional human photograph — Marcus Vance (male) or Elena Rostova (female)",
          status: "READY",
        },
        voice: {
          active: hasCartesia ? "CARTESIA_SONIC_3_6" : "NOT_CONFIGURED",
          status: hasCartesia ? "READY" : "ERROR",
          model: "sonic-3.6",
          personas: {
            male: { name: "Marcus Vance", voiceId: marcusVoiceId, configured: hasCartesia },
            female: { name: "Elena Rostova", voiceId: elenaVoiceId, configured: hasCartesia },
          },
          error: hasCartesia ? null : "CARTESIA_API_KEY not configured. Set it server-side in .env",
        },
        stt: {
          active: hasCartesia ? "CARTESIA_INK_2" : "NOT_CONFIGURED",
          status: hasCartesia ? "READY" : "ERROR",
          model: "ink-2",
          features: ["turn.start", "turn.update", "turn.eager_end", "turn.end"],
          error: hasCartesia ? null : "CARTESIA_API_KEY not configured. Set it server-side in .env",
        },
        brain: { active: "VEYRA_ADAPTIVE_INTERVIEW_BRAIN", status: "READY" },
        database: { active: "POSTGRESQL_NEON", status: "CONNECTED" },
      },
    },
    200,
    { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" }
  );
}

function handleProviders(): Response {
  const grouped = AIProviderRegistry.getProvidersByCategory();
  return jsonResponse(
    {
      success: true,
      activeCount: AIProviderRegistry.getActiveProviders().length,
      providers: AIProviderRegistry.getAllProviders(),
      categories: grouped,
    },
    200,
    { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" }
  );
}

async function handleHealth(env: EdgeEnv): Promise<Response> {
  const nowMs = Date.now();
  if (cachedHealthState && cachedHealthState.expiresAt > nowMs) {
    return jsonResponse(
      { ...cachedHealthState.payload, cached: true },
      cachedHealthState.isHealthy ? 200 : 503,
      { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" }
    );
  }

  if (!healthInflight) {
    healthInflight = (async () => {
      const sql = getSql(env);
      let dbStatus = sql ? "disconnected" : "unconfigured";
      if (sql) {
        try {
          await sql("SELECT 1");
          dbStatus = "connected";
        } catch {
          dbStatus = "disconnected";
        }
      }

      const cartesiaConfigured = Boolean(env.CARTESIA_API_KEY);
      const groqConfigured = Boolean(env.GROQ_API_KEY);
      const openrouterConfigured = Boolean(env.OPENROUTER_API_KEY);
      const geminiConfigured = Boolean(env.GEMINI_API_KEY);
      const strictFree = env.STRICT_FREE_MODE === "true" || env.STRICT_FREE_MODE === undefined;
      const isHealthy = dbStatus === "connected" && (groqConfigured || openrouterConfigured || geminiConfigured);

      const authority = getAuthoritySnapshotSync(env);
      const coreSnap = getDomainMetricsSnapshot(env, authority.activeWriter);
      const mongoSummary = getEdgeMongoStatusSummary(env);

      const payload = {
        status: isHealthy ? "healthy" : "degraded",
        environment: env.NODE_ENV || "production",
        strictFreeMode: strictFree,
        ha: {
          activeCoreDomain: authority.activeWriter,
          promotionEpoch: authority.epoch,
          fencedDomains: authority.fencedDomains,
          circuitState: coreSnap.circuitState,
        },
        services: {
          database: dbStatus,
          mongodbOperational: mongoSummary.state,
          mongodbEnabled: mongoSummary.flags.enabled,
          cartesiaVoice: cartesiaConfigured ? "configured" : "unconfigured",
          aiProviders: {
            groq: groqConfigured ? "ready" : "unconfigured",
            openrouter: openrouterConfigured ? "ready" : "unconfigured",
            gemini: geminiConfigured ? "ready" : "unconfigured",
          },
          storage: env.R2_ACCOUNT_ID ? "Cloudflare_R2" : "database_fallback",
          realtimeTransport: env.NEXT_PUBLIC_CLOUDFLARE_WS_URL
            ? "CloudflareDurableObjectTransport"
            : "CartesiaDirectTokenWebSocket",
        },
        architecture: {
          framework: "Next.js 15 App Router",
          platform: "Cloudflare Workers (Edge Fast-Path)",
          databaseTarget: "PostgreSQL (Neon Free) + MongoDB Atlas (Feature-Flagged)",
          paymentRequired: false,
        },
        timestamp: new Date().toISOString(),
      };
      cachedHealthState = { expiresAt: Date.now() + HEALTH_CACHE_TTL_MS, payload, isHealthy };
      return { payload, isHealthy };
    })().finally(() => {
      healthInflight = null;
    });
  }

  const resolved = await healthInflight;
  return jsonResponse(
    resolved.payload,
    resolved.isHealthy ? 200 : 503,
    { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" }
  );
}

async function handlePublicMetrics(env: EdgeEnv): Promise<Response> {
  const nowMs = Date.now();
  if (cachedPublicMetrics && cachedPublicMetrics.expiresAt > nowMs) {
    return jsonResponse(cachedPublicMetrics.payload, 200, {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    });
  }

  if (!publicMetricsInflight) {
    publicMetricsInflight = (async () => {
      const sql = getSql(env);
      if (!sql) return null;
      const rows = await sql(
        `SELECT
          (SELECT COUNT(*)::int FROM "User") AS "userCount",
          (SELECT COUNT(*)::int FROM "Interview") AS "interviewTotalCount",
          (SELECT COUNT(*)::int FROM "Interview" WHERE "status" = 'COMPLETED') AS "interviewCount",
          (SELECT COUNT(*)::int FROM "Job" WHERE "status" = 'PUBLISHED') AS "jobCount"`
      );
      const row = rows[0] as Record<string, any>;
      const payload = {
        success: true,
        users: Number(row?.userCount || 0),
        interviewsTotal: Number(row?.interviewTotalCount || 0),
        interviewsCompleted: Number(row?.interviewCount || 0),
        publishedJobs: Number(row?.jobCount || 0),
        measurementDefinition: "Direct verified database row counts (unpadded)",
        period: "all_time",
        timestamp: new Date().toISOString(),
      };
      cachedPublicMetrics = { expiresAt: Date.now() + PUBLIC_METRICS_TTL_MS, payload };
      return payload;
    })().finally(() => {
      publicMetricsInflight = null;
    });
  }

  try {
    const payload = await publicMetricsInflight;
    if (!payload) {
      return jsonResponse({ success: false, users: null, interviewsTotal: null, interviewsCompleted: null, publishedJobs: 0 }, 500);
    }
    return jsonResponse(payload, 200, {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    });
  } catch (err) {
    console.error("[edge-api public-metrics] Failed:", err);
    return jsonResponse({ success: false, users: null, interviewsTotal: null, interviewsCompleted: null, publishedJobs: 0 }, 500);
  }
}

async function handleFoundingAccessGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response | null> {
  const hasCookie = Boolean(getCookie(req, SESSION_COOKIE));
  const nowMs = Date.now();
  let offerEntry =
    cachedFoundingOffer && cachedFoundingOffer.expiresAt > nowMs ? cachedFoundingOffer : null;
  const sql = !offerEntry || hasCookie ? getSql(env) : null;

  if (!offerEntry) {
    if (!foundingOfferInflight) {
      foundingOfferInflight = (async () => {
        let cfg: Record<string, any> = {};
        let activatedGenuineAccounts = 0;

        if (sql) {
          try {
            const [cfgRows, countRows] = await sql.transaction([
              sql(
                `SELECT "offerName", "status", "freeMonthsDuration", "maxFoundingAccounts",
                        "candidateFairUseMonthlyCap", "employerPilotCap", "offerStartsAt", "offerClosesAt"
                 FROM "FoundingAccessConfig" WHERE "id" = 'FOUNDING_ACCESS_8M' LIMIT 1`,
                []
              ),
              sql(`SELECT COUNT(*)::int AS cnt FROM "FoundingAccessGrant"`, []),
            ]);
            if (cfgRows[0]) cfg = cfgRows[0] as Record<string, any>;
            activatedGenuineAccounts = Number((countRows[0] as any)?.cnt || 0);
          } catch {}
        }

        const status = String(cfg.status || "ACTIVE");
        const maxFoundingAccounts = Number(cfg.maxFoundingAccounts) || 500;
        const remainingCapacity = Math.max(0, maxFoundingAccounts - activatedGenuineAccounts);
        const now = new Date();
        const startsOk = !cfg.offerStartsAt || now >= new Date(cfg.offerStartsAt);
        const closesOk = !cfg.offerClosesAt || now <= new Date(cfg.offerClosesAt);

        const payload = {
          offerName: cfg.offerName || "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
          status,
          freeMonthsDuration: Number(cfg.freeMonthsDuration) || 8,
          candidateFairUseMonthlyCap: Number(cfg.candidateFairUseMonthlyCap) || 12,
          employerPilotCap: Number(cfg.employerPilotCap) || 25,
          maxFoundingAccounts,
          activatedGenuineAccounts,
          remainingCapacity,
          offerCurrentlyOpen: status === "ACTIVE" && startsOk && closesOk && remainingCapacity > 0,
          paymentCardRequired: false,
          autoRenew: false,
        };
        const entry = {
          expiresAt: Date.now() + FOUNDING_OFFER_TTL_MS,
          payload,
          anonJson: JSON.stringify({ success: true, authenticated: false, offer: payload }),
        };
        cachedFoundingOffer = entry;
        return entry;
      })().finally(() => {
        foundingOfferInflight = null;
      });
    }
    offerEntry = await foundingOfferInflight;
  }

  if (!hasCookie) {
    return new Response(offerEntry.anonJson, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        "X-Veyra-Edge": "1",
      },
    });
  }

  const session = await verifyEdgeSession(req, env, ctx);
  const offerPayload = offerEntry.payload;
  if (!session) {
    return new Response(offerEntry.anonJson, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30",
        "X-Veyra-Edge": "1",
      },
    });
  }

  const cachedUser = userFoundingStatusCache.get(session.userId);
  if (cachedUser && cachedUser.expiresAt > nowMs) {
    return new Response(cachedUser.payloadJson, {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" },
    });
  }

  let grantRow: Record<string, any> | null = null;
  let usedCycle = 0;
  if (sql) {
    try {
      const [gRows, uRows] = await sql.transaction([
        sql(`SELECT * FROM "FoundingAccessGrant" WHERE "userId" = $1 LIMIT 1`, [session.userId]),
        sql(
          `SELECT COUNT(*)::int AS cnt FROM "Interview"
           WHERE "userId" = $1 AND "createdAt" >= NOW() - INTERVAL '30 days'`,
          [session.userId]
        ),
      ]);
      grantRow = (gRows[0] as Record<string, any>) || null;
      usedCycle = Number((uRows[0] as Record<string, any>)?.cnt || 0);
    } catch {}
  }

  const cap = Number(grantRow?.monthlyFairUseCap || offerPayload.candidateFairUseMonthlyCap || 12);
  const expMs = grantRow?.expiresAt ? new Date(grantRow.expiresAt).getTime() : 0;
  const isActive = Boolean(grantRow && grantRow.status === "ACTIVE" && expMs > nowMs);
  const daysRemaining = isActive ? Math.max(0, Math.ceil((expMs - nowMs) / 86400_000)) : 0;

  const userPayloadJson = JSON.stringify({
    success: true,
    authenticated: true,
    offer: offerPayload,
    userStatus: {
      hasGrant: Boolean(grantRow),
      isActive,
      isExpired: Boolean(grantRow && (!isActive || grantRow.status === "EXPIRED")),
      fairUseCapReached: usedCycle >= cap,
      grant: grantRow,
      config: offerPayload,
      usedThis30DayCycle: usedCycle,
      remainingThis30DayCycle: Math.max(0, cap - usedCycle),
      daysRemaining,
      needsExpiryNotification: isActive && daysRemaining <= 14,
      estimatedAiCostUsd: 0,
    },
  });
  if (userFoundingStatusCache.size > 200) userFoundingStatusCache.clear();
  userFoundingStatusCache.set(session.userId, { expiresAt: nowMs + 15_000, payloadJson: userPayloadJson });

  return new Response(userPayloadJson, {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" },
  });
}

function matchesCategorySlug(job: Record<string, any>, jobCategorySlug: string, targetSlug: string): boolean {
  const slug = targetSlug.toLowerCase().trim();
  const cats = String(job.categories || "").toLowerCase();
  const title = String(job.title || "").toLowerCase();
  const empType = String(job.employmentType || "").toUpperCase();
  const expLevel = String(job.experienceLevel || "").toUpperCase();
  const workMode = String(job.workMode || "").toUpperCase();

  if (slug === "software-engineering" || slug === "software-engineering-jobs") {
    return (
      jobCategorySlug === "software-engineering" ||
      jobCategorySlug === "software-engineering-jobs" ||
      cats.includes("software-engineering") ||
      title.includes("software engineer") ||
      title.includes("software development engineer") ||
      title.includes("sde")
    );
  }
  if (slug === "ai-ml-jobs" || slug === "ai-ml") {
    return (
      jobCategorySlug === "ai-ml-jobs" ||
      jobCategorySlug === "ai-ml" ||
      cats.includes("ai-ml") ||
      title.includes("ai/") ||
      title.includes("/ai") ||
      title.includes(" ai ") ||
      title.startsWith("ai ") ||
      title.endsWith(" ai") ||
      title.includes("artificial intelligence") ||
      title.includes("machine learning") ||
      title.includes("deep learning")
    );
  }
  if (slug === "internships" || slug === "internship") {
    return (
      jobCategorySlug === "internships" ||
      jobCategorySlug === "internship" ||
      cats.includes("internship") ||
      empType === "INTERNSHIP" ||
      title.includes("intern")
    );
  }
  if (slug === "fresher-jobs" || slug === "fresher") {
    return (
      jobCategorySlug === "fresher-jobs" ||
      jobCategorySlug === "fresher" ||
      cats.includes("fresher") ||
      (expLevel === "FRESHER" && empType !== "INTERNSHIP" && !title.includes("intern"))
    );
  }
  if (slug === "backend-developer-jobs" || slug === "backend") {
    return (
      jobCategorySlug === "backend-developer-jobs" ||
      jobCategorySlug === "backend" ||
      cats.includes("backend") ||
      title.includes("backend")
    );
  }
  if (slug === "frontend-developer-jobs" || slug === "frontend") {
    return (
      jobCategorySlug === "frontend-developer-jobs" ||
      jobCategorySlug === "frontend" ||
      cats.includes("frontend") ||
      title.includes("frontend") ||
      title.includes("front-end")
    );
  }
  if (slug === "full-stack-developer-jobs" || slug === "full-stack" || slug === "fullstack") {
    return (
      jobCategorySlug === "full-stack-developer-jobs" ||
      jobCategorySlug === "fullstack" ||
      cats.includes("full-stack") ||
      cats.includes("fullstack") ||
      title.includes("fullstack") ||
      title.includes("full stack")
    );
  }
  if (slug === "remote-jobs" || slug === "remote") {
    return (
      jobCategorySlug === "remote-jobs" ||
      jobCategorySlug === "remote" ||
      cats.includes("remote") ||
      workMode === "REMOTE"
    );
  }
  if (slug === "data-science-jobs" || slug === "data-science") {
    return (
      jobCategorySlug === "data-science-jobs" ||
      jobCategorySlug === "data-science" ||
      cats.includes("data-science") ||
      title.includes("data scientist") ||
      title.includes("data science") ||
      title.includes("data analyst")
    );
  }
  return jobCategorySlug === slug || cats.includes(slug);
}

function toValidDate(value: unknown, fallback: Date): Date {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  return fallback;
}

function xmlResponse(xml: string): Response {
  return new Response(xml, { status: 200, headers: XML_CACHE_HEADERS });
}

async function handleSitemapGet(pathname: string, env: EdgeEnv): Promise<Response | null> {
  const nowMs = Date.now();
  const cached = cachedSitemaps.get(pathname);
  if (cached && cached.expiresAt > nowMs) {
    return xmlResponse(cached.xml);
  }

  const sql = getSql(env);
  if (!sql) return null;

  if (pathname === "/sitemap-jobs.xml") {
    const [jobRows, tombstoneRows] = await sql.transaction([
      sql(
        `SELECT "slug", "updatedAt", "createdAt" FROM "Job"
         WHERE "status" = 'PUBLISHED' AND "deletedAt" IS NULL
           AND ("applicationDeadline" IS NULL OR "applicationDeadline" >= NOW())
         ORDER BY "updatedAt" DESC LIMIT 2000`
      ),
      sql(`SELECT "slug" FROM "DeletedJobSlug"`),
    ]);
    const deletedSet = new Set((tombstoneRows as any[]).map((t) => t.slug));
    const entries: SitemapEntry[] = (jobRows as any[])
      .filter((j) => j.slug && !deletedSet.has(j.slug))
      .map((j) => ({
        url: `${SITE_BASE_URL}/jobs/${j.slug}`,
        lastModified: toValidDate(j.updatedAt || j.createdAt, STATIC_CONTENT_LASTMOD),
        changeFrequency: "daily",
        priority: 0.9,
      }));
    const xml = renderUrlSetXml(entries);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  if (pathname === "/sitemap-companies.xml") {
    const compRows = (await sql(
      `SELECT c."slug", c."updatedAt", MAX(j."updatedAt") AS "latestJobUpdatedAt"
       FROM "Company" c
       INNER JOIN "Job" j ON j."companyId" = c."id"
       WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL
         AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       GROUP BY c."id", c."slug", c."updatedAt"
       ORDER BY "latestJobUpdatedAt" DESC
       LIMIT 500`
    )) as any[];
    const entries: SitemapEntry[] = compRows.map((c) => ({
      url: `${SITE_BASE_URL}/jobs/company/${c.slug}`,
      lastModified: toValidDate(c.latestJobUpdatedAt || c.updatedAt, STATIC_CONTENT_LASTMOD),
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    const xml = renderUrlSetXml(entries);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  const [catRows, activeJobRows, tombstoneRows, compRows] = await sql.transaction([
    sql(`SELECT "id", "slug", "updatedAt" FROM "JobCategory" ORDER BY "order" ASC`),
    sql(
      `SELECT "slug", "categoryId", "categories", "employmentType", "experienceLevel", "workMode", "title", "updatedAt", "createdAt"
       FROM "Job"
       WHERE "status" = 'PUBLISHED' AND "deletedAt" IS NULL
         AND ("applicationDeadline" IS NULL OR "applicationDeadline" >= NOW())
       ORDER BY "updatedAt" DESC
       LIMIT 2000`
    ),
    sql(`SELECT "slug" FROM "DeletedJobSlug"`),
    sql(
      `SELECT c."slug", c."updatedAt", MAX(j."updatedAt") AS "latestJobUpdatedAt"
       FROM "Company" c
       INNER JOIN "Job" j ON j."companyId" = c."id"
       WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL
         AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       GROUP BY c."id", c."slug", c."updatedAt"
       LIMIT 500`
    ),
  ]);

  const catSlugById = new Map<string, string>();
  for (const cat of catRows as any[]) {
    catSlugById.set(cat.id, String(cat.slug || "").toLowerCase());
  }

  const categoryEntries: SitemapEntry[] = [];
  for (const cat of catRows as any[]) {
    const latest = (activeJobRows as any[]).find((j) =>
      matchesCategorySlug(j, catSlugById.get(j.categoryId) || "", cat.slug)
    );
    if (!latest) continue;
    categoryEntries.push({
      url: `${SITE_BASE_URL}/jobs/category/${cat.slug}`,
      lastModified: toValidDate(latest.updatedAt || cat.updatedAt, STATIC_CONTENT_LASTMOD),
      changeFrequency: "daily",
      priority: 0.9,
    });
  }

  if (pathname === "/sitemap-categories.xml") {
    const xml = renderUrlSetXml(categoryEntries);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  const deletedSet = new Set((tombstoneRows as any[]).map((t) => t.slug));
  const jobEntries: SitemapEntry[] = (activeJobRows as any[])
    .filter((j) => j.slug && !deletedSet.has(j.slug))
    .map((j) => ({
      url: `${SITE_BASE_URL}/jobs/${j.slug}`,
      lastModified: toValidDate(j.updatedAt || j.createdAt, STATIC_CONTENT_LASTMOD),
      changeFrequency: "daily",
      priority: 0.9,
    }));

  const companyEntries: SitemapEntry[] = (compRows as any[]).map((c) => ({
    url: `${SITE_BASE_URL}/jobs/company/${c.slug}`,
    lastModified: toValidDate(c.latestJobUpdatedAt || c.updatedAt, STATIC_CONTENT_LASTMOD),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  if (pathname === "/sitemap-index.xml") {
    const maxDate = (items: SitemapEntry[]) =>
      items.reduce((acc, it) => (it.lastModified > acc ? it.lastModified : acc), STATIC_CONTENT_LASTMOD);
    const xml = renderSitemapIndexXml([
      { url: `${SITE_BASE_URL}/sitemap-pages.xml`, lastModified: STATIC_CONTENT_LASTMOD },
      { url: `${SITE_BASE_URL}/sitemap-resources.xml`, lastModified: STATIC_CONTENT_LASTMOD },
      { url: `${SITE_BASE_URL}/sitemap-jobs.xml`, lastModified: maxDate(jobEntries) },
      { url: `${SITE_BASE_URL}/sitemap-categories.xml`, lastModified: maxDate(categoryEntries) },
      { url: `${SITE_BASE_URL}/sitemap-companies.xml`, lastModified: maxDate(companyEntries) },
    ]);
    cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
    return xmlResponse(xml);
  }

  const toolEntries: SitemapEntry[] = STATIC_TOOL_PAGES.map((t) => ({
    url: `${SITE_BASE_URL}${t.path}`,
    lastModified: STATIC_CONTENT_LASTMOD,
    changeFrequency: t.changeFrequency,
    priority: t.priority,
  }));
  const xml = renderUrlSetXml([
    ...getPageSitemapEntries(),
    ...toolEntries,
    ...jobEntries.slice(0, 1000),
    ...categoryEntries,
    ...companyEntries.slice(0, 200),
    ...getBlogSitemapEntries(),
  ]);
  cachedSitemaps.set(pathname, { expiresAt: nowMs + SITEMAP_CACHE_TTL_MS, xml });
  return xmlResponse(xml);
}

/**
 * Lightweight Cloudflare Workers edge router executed prior to OpenNext middleware/handler.
 * Returns null to fall through to OpenNext for unsupported dynamic SSR routes and complex mutations.
 */
export async function handleEdgeApi(
  request: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  try {
    return await handleEdgeApiInner(request, env, ctx, url, pathname);
  } catch (err: any) {
    console.error("[EdgeApiRouter] Unhandled exception:", pathname, err?.message || err);
    if (pathname.startsWith("/api/")) {
      return jsonResponse(
        {
          error: err?.message || "Unexpected Edge API error",
          code: "EDGE_API_ERROR",
        },
        500,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    throw err;
  }
}

async function handleEdgeApiInner(
  request: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  url: URL,
  pathname: string
): Promise<Response | null> {
  const host = (request.headers.get("host") || url.host || "").toLowerCase().split(":")[0];

  if (host === "www.veyrai.world") {
    return Response.redirect(`https://veyrai.world${url.pathname}${url.search}`, 308);
  }

  const method = request.method.toUpperCase();

  // Block external access to internal static shell templates unconditionally
  if (
    pathname.startsWith("/_auth_shells") ||
    pathname.startsWith("/_edge_shells") ||
    pathname.startsWith("/_edge") ||
    pathname.startsWith("/edge-shell")
  ) {
    return new Response("Not Found", { status: 404, headers: PRIVATE_NO_STORE_HEADERS });
  }

  // Invalidate isolate caches immediately on job/campaign or permission/account mutations
  if (method !== "GET" && method !== "HEAD") {
    if (pathname === "/api/admin/demos") {
      clearDemoEdgeCaches();
    }
    if (pathname.startsWith("/api/admin/jobs") || pathname === "/api/jobs") {
      clearJobsEdgeCaches();
      cachedPublicMetrics = null;
      cachedFoundingOffer = null;
      cachedSitemaps.clear();
    }
    if (
      pathname.startsWith("/api/admin/") ||
      pathname === "/api/auth/delete-data" ||
      pathname === "/api/auth/reset-password" ||
      pathname === "/api/interviews/create"
    ) {
      clearAllEdgeSessionCache();
      userFoundingStatusCache.clear();
    }
  }

  if (method === "GET") {
    if (
      pathname === "/sitemap.xml" ||
      pathname === "/sitemap-index.xml" ||
      pathname === "/sitemap-jobs.xml" ||
      pathname === "/sitemap-categories.xml" ||
      pathname === "/sitemap-companies.xml"
    ) {
      return handleSitemapGet(pathname, env);
    }

    // Dynamic public job HTML pages with full server-rendered SEO metadata, JSON-LD & shell hydration
    // Bypass HTML shell injection when Next.js requests an App Router RSC payload (`?_rsc=` / `RSC: 1`).
    const isRscRequest = url.searchParams.has("_rsc") || request.headers.get("RSC") === "1";
    if (!isRscRequest) {
      if (pathname === "/jobs") {
        return handleJobsPortalHtmlGet(url, request, env, ctx, { type: "all" });
      }
      const jobCatMatch = pathname.match(/^\/jobs\/category\/([^/]+)$/);
      if (jobCatMatch) {
        return handleJobsPortalHtmlGet(url, request, env, ctx, {
          type: "category",
          slug: decodeURIComponent(jobCatMatch[1]),
        });
      }
      const jobCompMatch = pathname.match(/^\/jobs\/company\/([^/]+)$/);
      if (jobCompMatch) {
        return handleJobsPortalHtmlGet(url, request, env, ctx, {
          type: "company",
          slug: decodeURIComponent(jobCompMatch[1]),
        });
      }
      const jobDetailPageMatch = pathname.match(/^\/jobs\/([^/]+)$/);
      if (jobDetailPageMatch) {
        return handleJobDetailHtmlGet(jobDetailPageMatch[1], request, env, ctx);
      }
    }

    // Dynamic public org portal & demo preview shells (Edge fast-path < 6ms CPU)
    const portalPageMatch = pathname.match(/^\/p\/([^/]+)$/);
    if (portalPageMatch) {
      const portalRes = await handlePublicOrgPortalHtmlGet(decodeURIComponent(portalPageMatch[1]), env);
      if (portalRes) return portalRes;
    }
    const demoPageMatch = pathname.match(/^\/demo\/([^/]+)$/);
    if (demoPageMatch) {
      const demoRes = await handlePublicDemoHtmlGet(decodeURIComponent(demoPageMatch[1]), env, ctx);
      if (demoRes) return demoRes;
    }
    const verifyReportMatch = pathname.match(/^\/verify\/report\/([^/]+)$/);
    if (verifyReportMatch && !isRscRequest) {
      const verifyRes = await handlePublicVerifyReportHtmlGet(decodeURIComponent(verifyReportMatch[1]), request, env);
      if (verifyRes) return verifyRes;
    }

    // Analytics Geo Jurisdiction Policy (zero DB, < 1ms)
    if (pathname === "/api/analytics/policy") {
      const cf = (request as any).cf;
      const country = cf?.country || request.headers.get("cf-ipcountry") || null;
      const region = cf?.regionCode || request.headers.get("cf-region-code") || null;
      return jsonResponse(resolveAnalyticsGeoPolicy(country, region), 200, {
        ...PRIVATE_NO_STORE_HEADERS,
        "X-Veyra-Edge": "1",
      });
    }

    // Authenticated workspace shells & interview live/report shells (session-gated)
    const authShellRes = await handleAuthenticatedShellGet(pathname, url, request, env, ctx);
    if (authShellRes) return authShellRes;
    if (/^\/interviews\/[^/]+\/live$/.test(pathname)) {
      const liveShellRes = await handleInterviewLiveShellGet(request, url, env, ctx);
      if (liveShellRes) return liveShellRes;
    }

    // Public/System APIs
    if (pathname === "/api/system/capabilities") return handleCapabilities(env);
    if (pathname === "/api/system/providers") return handleProviders();
    if (pathname === "/api/health") return handleHealth(env);
    if (pathname === "/api/cartesia/health" || pathname === "/api/health/cartesia") {
      return handleCartesiaHealthGet(env, pathname);
    }
    if (pathname === "/api/cartesia/stt-token") return handleCartesiaSttToken(request, env, ctx);
    if (pathname === "/api/system/public-metrics") return handlePublicMetrics(env);
    if (pathname === "/api/founding-access") return handleFoundingAccessGet(request, env, ctx);

    // Auth APIs
    if (pathname === "/api/auth/session") return handleSessionGet(request, env, ctx);
    if (pathname === "/api/auth/sessions") return handleSessionsGet(request, env, ctx);
    if (pathname === "/api/auth/oauth/google") return handleOAuthInit(request, env, "google");
    if (pathname === "/api/auth/oauth/microsoft") return handleOAuthInit(request, env, "microsoft");
    if (pathname === "/api/auth/callback/google") return handleOAuthCallback(request, env, ctx, "google");
    if (pathname === "/api/auth/callback/microsoft") return handleOAuthCallback(request, env, ctx, "microsoft");

    // Workspace & Dashboard APIs
    if (pathname === "/api/github/repos") return handleGithubReposGet(request, env, ctx);
    const resumeDetailGetMatch = pathname.match(/^\/api\/resumes\/([^/]+)$/);
    if (resumeDetailGetMatch) {
      return handleResumeDetailEdgeGetOrDelete(decodeURIComponent(resumeDetailGetMatch[1]), "GET", request, env, ctx);
    }
    if (pathname === "/api/profile") return handleProfileGet(request, env, ctx);
    if (pathname === "/api/billing/entitlements" || pathname === "/api/entitlements") {
      return handleBillingEntitlementsGet(request, env, ctx);
    }
    if (pathname === "/api/billing/providers") {
      return handleBillingProvidersGet(env, request.headers.get("host") || url.hostname);
    }
    if (pathname === "/api/billing/overview") {
      return handleBillingOverviewEdgeGet(request, env, ctx);
    }
    if (pathname === "/api/billing/invoices") {
      return handleBillingInvoicesEdgeGet(request, env, ctx);
    }
    if (pathname === "/api/org/members") {
      return handleOrgMembersEdgeGet(request, env, ctx);
    }
    if (pathname === "/api/org/billing") {
      return handleOrgBillingEdgeGet(request, env, ctx);
    }
    if (pathname === "/api/payments/history") return handlePaymentsHistoryGet(request, env, ctx);
    if (pathname === "/api/referrals/student") return handleReferralsStudentGet(request, env, ctx);
    if (pathname === "/api/interviews/list") return handleInterviewsListGet(request, env, ctx);
    if (pathname === "/api/student/jobs") return handleStudentJobsGet(request, env, ctx);
    if (pathname === "/api/org/workspace") return handleOrgWorkspaceGet(request, env, ctx);
    if (pathname === "/api/admin/org-requests") return handleAdminOrgRequestsGet(request, env, ctx);
    if (pathname === "/api/admin/organisations") return handleAdminOrganisationsGet(request, env, ctx);
    if (pathname === "/api/admin/demos") return handleAdminDemosGet(request, env, ctx);
    if (pathname === "/api/admin/pipeline") return handleAdminPipelineGet(request, env, ctx);
    if (pathname === "/api/admin/infrastructure") return handleAdminInfrastructureGet(request, env, ctx);
    if (pathname === "/api/admin/intelligence") return handleAdminIntelligenceEdgeGet(request, env, ctx);
    if (pathname === "/api/admin/intelligence/presentation") return handleAdminPresentationEdgeGet(request, env, ctx);

    const publicOrgMatch = pathname.match(/^\/api\/org\/public\/([^/]+)$/);
    if (publicOrgMatch) {
      return handlePublicOrgPortalGet(decodeURIComponent(publicOrgMatch[1]), env);
    }
    const publicDemoMatch = pathname.match(/^\/api\/demos\/public\/([^/]+)$/);
    if (publicDemoMatch) {
      return handlePublicDemoTokenGet(decodeURIComponent(publicDemoMatch[1]), env);
    }

    const liveDataMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/live-data$/);
    if (liveDataMatch) {
      return handleInterviewLiveDataGet(decodeURIComponent(liveDataMatch[1]), request, env, ctx);
    }

    const reportDataMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/report-data$/);
    if (reportDataMatch) {
      return handleInterviewReportDataGet(decodeURIComponent(reportDataMatch[1]), request, env, ctx);
    }

    const reportShareGetMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/share$/);
    if (reportShareGetMatch) {
      return handleInterviewReportShareGet(decodeURIComponent(reportShareGetMatch[1]), request, env, ctx);
    }

    const publicReportShareMatch = pathname.match(/^\/api\/reports\/shared\/([^/]+)$/);
    if (publicReportShareMatch) {
      return handlePublicReportSharedGet(decodeURIComponent(publicReportShareMatch[1]), env);
    }

    // Resume Intelligence, Org Analytics, Partner API & Admin AI Control
    if (pathname === "/api/resume-intelligence") {
      return handleResumeIntelligenceListGet(request, env, ctx);
    }
    const riDetailGetMatch = pathname.match(/^\/api\/resume-intelligence\/([^/]+)$/);
    if (riDetailGetMatch) {
      return handleResumeIntelligenceDetailGet(decodeURIComponent(riDetailGetMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/org/resume-analytics") {
      return handleOrgResumeAnalyticsGet(request, env, ctx);
    }
    if (pathname === "/api/org/partner-keys") {
      return handleOrgPartnerKeysGet(request, env, ctx);
    }
    if (pathname === "/api/partner/v1/usage") {
      return handlePartnerV1UsageGet(request, env);
    }
    if (pathname === "/api/partner/v1/capabilities") {
      return handlePartnerV1CapabilitiesGet(request, env);
    }
    if (pathname === "/api/partner/v1/learners") {
      return handlePartnerV1Learners(request, env);
    }
    if (pathname === "/api/partner/v1/cohorts") {
      return handlePartnerV1Cohorts(request, env);
    }
    if (pathname === "/api/partner/v1/assessment-templates") {
      return handlePartnerV1AssessmentTemplates(request, env);
    }
    if (pathname === "/api/partner/v1/assessments") {
      return handlePartnerV1AssessmentsOrLaunch(request, env, "assessments");
    }
    if (pathname === "/api/partner/v1/results") {
      return handlePartnerV1ResultsGet(request, env, null);
    }
    const partnerResultMatch = pathname.match(/^\/api\/partner\/v1\/results\/([^/]+)$/);
    if (partnerResultMatch) {
      return handlePartnerV1ResultsGet(request, env, decodeURIComponent(partnerResultMatch[1]));
    }
    if (pathname === "/api/partner/v1/webhooks") {
      return handlePartnerV1Webhooks(request, env);
    }
    if (pathname === "/api/partner/v1/openapi.json") {
      return handlePartnerV1OpenApiOrPackageGet(request, env, "openapi");
    }
    if (pathname === "/api/partner/v1/package") {
      return handlePartnerV1OpenApiOrPackageGet(request, env, "package");
    }
    if (pathname === "/api/org/self-register") {
      return handleOrgSelfRegisterConfigGet(request, env, ctx);
    }
    if (pathname === "/api/org/partner-studio") {
      return handleOrgPartnerStudioGet(request, env, ctx);
    }
    if (pathname === "/api/admin/partner-studio") {
      return handleAdminPartnerStudioOverviewGet(request, env, ctx);
    }
    if (pathname === "/api/admin/partner-studio/free-plan") {
      return handleAdminPartnerStudioFreePlanGetOrPatch(request, env, ctx);
    }
    const pubLaunchGetMatch = pathname.match(/^\/api\/org\/public\/([^/]+)\/launch$/);
    if (pubLaunchGetMatch) {
      return handlePublicPortalLaunch(decodeURIComponent(pubLaunchGetMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/admin/ai-control") {
      return handleAdminAiControlGet(request, env, ctx);
    }

    // VEYRAI INTEGRITY, RECALL, SHIFT & FORK GET endpoints (module-flag gated)
    if (pathname === "/api/intelligence/flags" || pathname === "/api/admin/intelligence-flags") {
      return handleIntelligenceFlagsGet(request, env, ctx);
    }
    if (pathname === "/api/recall/profile") {
      return handleRecallProfileGet(request, env, ctx);
    }
    if (pathname === "/api/shift/scenarios") {
      return handleShiftScenariosGetOrPost(request, env, ctx);
    }
    if (pathname === "/api/fork/experiments") {
      return handleForkExperimentsGetOrPost(request, env, ctx);
    }
    if (pathname === "/api/workforce/workflows") {
      return handleWorkforceWorkflowSavePost(request, env, ctx);
    }
    if (pathname === "/api/workforce/runs") {
      return handleWorkforceRunPost(request, env, ctx);
    }
    const wfApprovalMatch = pathname.match(/^\/api\/workforce\/approvals\/([^/]+)$/);
    if (wfApprovalMatch) {
      return handleWorkforceApprovalDecisionPost(decodeURIComponent(wfApprovalMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/workforce/interact") {
      return handleWorkforceInteractPost(request, env, ctx);
    }
    if (pathname === "/api/workforce/fork") {
      return handleWorkforceForkPost(request, env, ctx);
    }
    if (pathname === "/api/workforce/submit") {
      return handleWorkforceSubmitPost(request, env, ctx);
    }
    if (pathname === "/api/partner/v1/workforce/fork") {
      return handlePartnerV1WorkforceForkPost(request, env);
    }
    if (pathname === "/api/partner/v1/recall") {
      return handlePartnerV1IntelligenceGet(request, env, "recall");
    }
    if (pathname === "/api/partner/v1/shift") {
      return handlePartnerV1IntelligenceGet(request, env, "shift");
    }
    if (pathname === "/api/partner/v1/fork") {
      return handlePartnerV1IntelligenceGet(request, env, "fork");
    }
    if (pathname === "/api/workforce/studio") {
      return handleWorkforceStudioGet(request, env, ctx);
    }
    const wfRunGetMatch = pathname.match(/^\/api\/workforce\/runs\/([^/]+)$/);
    if (wfRunGetMatch) {
      return handleWorkforceRunByIdGet(decodeURIComponent(wfRunGetMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/partner/v1/workforce/scenarios") {
      return handlePartnerV1WorkforceGet(request, env);
    }

    // VEYRAI DELTA GET endpoints
    if (pathname === "/api/delta/taxonomy") {
      return handleDeltaTaxonomyGet(request, env);
    }
    if (pathname === "/api/delta/passport") {
      return handleDeltaPassportGet(request, env, ctx);
    }
    const deltaSharedMatch = pathname.match(/^\/api\/delta\/shared\/([^/]+)$/);
    if (deltaSharedMatch) {
      return handleDeltaSharedTokenGet(decodeURIComponent(deltaSharedMatch[1]), env);
    }
    const deltaSessionGetMatch = pathname.match(/^\/api\/delta\/sessions\/([^/]+)$/);
    if (deltaSessionGetMatch) {
      return handleDeltaSessionGet(decodeURIComponent(deltaSessionGetMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/org/delta") {
      return handleOrgDeltaGet(request, env, ctx);
    }
    if (pathname === "/api/admin/delta-analytics") {
      return handleAdminDeltaAnalyticsGet(request, env, ctx);
    }
    if (pathname === "/api/partner/v1/delta/evidence") {
      return handlePartnerV1DeltaEvidenceGet(request, env);
    }
    const partnerDeltaSessionGetMatch = pathname.match(/^\/api\/partner\/v1\/delta\/sessions\/([^/]+)$/);
    if (partnerDeltaSessionGetMatch) {
      return handlePartnerV1DeltaSessionGet(decodeURIComponent(partnerDeltaSessionGetMatch[1]), request, env);
    }
    const partnerDeltaCredMatch = pathname.match(/^\/api\/partner\/v1\/delta\/credentials\/([^/]+)$/);
    if (partnerDeltaCredMatch) {
      return handlePartnerV1DeltaCredentialVerifyGet(decodeURIComponent(partnerDeltaCredMatch[1]), env);
    }

    // Jobs APIs
    if (pathname === "/api/admin/jobs") return handleAdminJobsListGet(url, request, env, ctx);
    if (pathname === "/api/admin/jobs/metadata") return handleAdminJobsMetadataGet(request, env, ctx);
    if (pathname === "/api/admin/jobs/analytics") return handleAdminJobsAnalyticsGet(request, env, ctx);
    if (pathname === "/api/admin/jobs/submissions") return handleAdminJobsSubmissionsGet(request, env, ctx);
    if (pathname === "/api/admin/jobs/reports") return handleAdminJobsReportsGet(url, request, env, ctx);
    const companyLogoMatch = pathname.match(/^\/api\/companies\/([^/]+)\/logo$/);
    if (companyLogoMatch) return handleCompanyLogoGet(companyLogoMatch[1], env, url.searchParams.get("v"));
    if (pathname === "/api/jobs") return handleJobsListApiGet(url, env);
    const jobSlugApiMatch = pathname.match(/^\/api\/jobs\/([^/]+)$/);
    if (jobSlugApiMatch) {
      return handleJobDetailApiGet(jobSlugApiMatch[1], request, env, ctx);
    }

    // Unauthenticated fast-reject guards
    if ((pathname === "/dashboard" || pathname.startsWith("/dashboard/")) && !getCookie(request, SESSION_COOKIE)) {
      return new Response(null, { status: 307, headers: { Location: "/login", ...PRIVATE_NO_STORE_HEADERS } });
    }
    if (pathname.startsWith("/api/admin/") && !getCookie(request, SESSION_COOKIE)) {
      return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    }
  } else if (method === "POST") {
    if (pathname === "/api/interviews/create") return handleInterviewCreatePost(request, env, ctx);

    const ivStartMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/start$/);
    if (ivStartMatch) return handleInterviewStartPost(decodeURIComponent(ivStartMatch[1]), request, env, ctx);

    const ivTurnMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/turn$/);
    if (ivTurnMatch) return handleInterviewTurnPost(decodeURIComponent(ivTurnMatch[1]), request, env, ctx);

    const ivRoundMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/round$/);
    if (ivRoundMatch) return handleInterviewRoundPost(decodeURIComponent(ivRoundMatch[1]), request, env, ctx);

    const ivAgentToolMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/agent-tool$/);
    if (ivAgentToolMatch) return handleInterviewAgentToolPost(decodeURIComponent(ivAgentToolMatch[1]), request, env, ctx);

    const ivCompleteMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/complete$/);
    if (ivCompleteMatch) return handleInterviewCompletePost(decodeURIComponent(ivCompleteMatch[1]), request, env, ctx);

    const ivEvaluateMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/evaluate$/);
    if (ivEvaluateMatch) return handleInterviewEvaluatePost(decodeURIComponent(ivEvaluateMatch[1]), request, env, ctx);

    const ivIntegrityMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/integrity-event$/);
    if (ivIntegrityMatch) return handleInterviewIntegrityEventPost(decodeURIComponent(ivIntegrityMatch[1]), request, env, ctx);

    const ivSwitchMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/switch-interviewer$/);
    if (ivSwitchMatch) return handleInterviewSwitchInterviewerPost(decodeURIComponent(ivSwitchMatch[1]), request, env, ctx);

    const ivSharePostMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/share$/);
    if (ivSharePostMatch) return handleInterviewReportSharePost(decodeURIComponent(ivSharePostMatch[1]), request, env, ctx);

    const adjudicateMatch = pathname.match(/^\/api\/company\/assessments\/([^/]+)\/adjudicate$/);
    if (adjudicateMatch) return handleAssessmentAdjudicateEdgePost(decodeURIComponent(adjudicateMatch[1]), request, env, ctx);

    if (pathname === "/api/auth/logout") return handleLogoutPost(request, env);
    if (pathname === "/api/auth/signup") return handleEdgePasswordRouteGuard("signup", request, env);
    if (pathname === "/api/auth/login") return handleEdgePasswordRouteGuard("login", request, env);
    if (pathname === "/api/auth/forgot-password") return handleEdgeForgotPasswordPost(request, env);
    if (pathname === "/api/auth/recovery-signin") return handleEdgeRecoveryVerifyPost(request, env, ctx);
    if (pathname === "/api/auth/account-recovery") return handleEdgeAccountRecoveryRequestPost(request, env);
    if (pathname === "/api/auth/reset-password") return handleEdgePasswordRouteGuard("reset-password", request, env);
    if (pathname === "/api/org/switch") return handleOrgSwitchEdgePost(request, env, ctx);
    if (pathname === "/api/org/invitations") return handleOrgInvitationsPost(request, env, ctx);
    if (pathname === "/api/org/invitations/bulk") return handleOrgInvitationsBulkPost(request, env, ctx);
    if (pathname === "/api/org/invitations/accept") return handleOrgInvitationAcceptPost(request, env, ctx);
    if (pathname === "/api/org/requests") return handleOrgRequestsPost(request, env, ctx);
    if (pathname === "/api/admin/demos") return handleAdminDemosPost(request, env, ctx);
    if (pathname === "/api/admin/pipeline") return handleAdminPipelinePost(request, env, ctx);
    if (pathname === "/api/admin/infrastructure") return handleAdminInfrastructurePost(request, env, ctx);
    if (pathname === "/api/admin/intelligence/presentation") return handleAdminPresentationEdgePost(request, env, ctx);
    const orgReqDecisionMatch = pathname.match(/^\/api\/admin\/org-requests\/([^/]+)\/decision$/);
    if (orgReqDecisionMatch) {
      return handleAdminOrgRequestDecisionPost(
        decodeURIComponent(orgReqDecisionMatch[1]),
        request,
        env,
        ctx
      );
    }
    if (pathname === "/api/auth/email-otp/request") return handleEmailOtpRequest(request, env);
    if (pathname === "/api/auth/email-otp/verify") return handleEmailOtpVerify(request, env);
    if (pathname === "/api/analytics/collect") return handleEdgeAnalyticsCollectPost(request, env);
    if (pathname === "/api/github/analyze") return handleGithubAnalyzePost(request, env, ctx);
    if (pathname === "/api/resumes/upload") return handleResumeUploadEdgePost(request, env, ctx);
    if (pathname === "/api/jobs/analyze") return handleJobDescriptionAnalyzeEdgePost(request, env, ctx);
    if (pathname === "/api/profile") return handleProfilePost(request, env, ctx);
    if (pathname === "/api/create-order" || pathname === "/api/razorpay/create-order") {
      return handleCreateOrderEdgePost(request, env, ctx, { requireAuth: false });
    }
    if (pathname === "/api/payments/create-order") {
      return handleCreateOrderEdgePost(request, env, ctx, { requireAuth: true });
    }
    if (pathname === "/api/verify-payment" || pathname === "/api/razorpay/verify-payment") {
      return handleVerifyPaymentEdgePost(request, env, ctx, { requireAuth: false });
    }
    if (pathname === "/api/payments/verify") {
      return handleVerifyPaymentEdgePost(request, env, ctx, { requireAuth: true });
    }
    if (pathname === "/api/webhooks/razorpay") {
      return handleRazorpayWebhookEdgePost(request, env);
    }
    if (pathname === "/api/billing/dodo/checkout") {
      return handleDodoCheckoutEdgePost(request, env, ctx);
    }
    if (pathname === "/api/billing/dodo/reconcile") {
      return handleDodoReconcileEdgePost(request, env, ctx);
    }
    if (pathname === "/api/billing/dodo/refund") {
      return handleDodoRefundEdgePost(request, env, ctx);
    }
    if (pathname === "/api/billing/dodo/subscription") {
      return handleDodoSubscriptionEdgePost(request, env, ctx);
    }
    if (pathname === "/api/webhooks/dodo") {
      return handleDodoWebhookEdgePost(request, env, ctx);
    }

    const saveMatch = pathname.match(/^\/api\/jobs\/([^/]+)\/save$/);
    if (saveMatch) return handleJobSavePost(saveMatch[1], request, env, ctx);

    const viewMatch = pathname.match(/^\/api\/jobs\/([^/]+)\/(view|click)$/);
    if (viewMatch) {
      return handleJobViewOrClickPost(viewMatch[1], viewMatch[2] as "view" | "click", request, env, ctx);
    }

    if (pathname === "/api/cartesia/tts") return handleCartesiaTtsPost(request, env, ctx);
    if (pathname === "/api/cartesia/stt-token") return handleCartesiaSttToken(request, env, ctx);
    if (pathname === "/api/cartesia/agent-session") return handleCartesiaAgentSessionPost(request, env, ctx);
    if (pathname === "/api/cartesia/agent-webhook") return handleCartesiaAgentWebhookPost(request, env, ctx);
    const redactCallMatch = pathname.match(/^\/api\/cartesia\/calls\/([^/]+)\/redact$/);
    if (redactCallMatch) {
      return handleCartesiaCallRedactPost(decodeURIComponent(redactCallMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/code/execute") return handleCodeExecutePost(request, env, ctx);

    // Resume Intelligence POST
    if (pathname === "/api/resume-intelligence") {
      return handleResumeIntelligenceUploadPost(request, env, ctx);
    }
    const riActionPostMatch = pathname.match(
      /^\/api\/resume-intelligence\/([^/]+)\/(analyze|versions|export|advisor)$/
    );
    if (riActionPostMatch) {
      const docId = decodeURIComponent(riActionPostMatch[1]);
      const subAction = riActionPostMatch[2];
      if (subAction === "analyze") return handleResumeIntelligenceAnalyzePost(docId, request, env, ctx);
      if (subAction === "versions") return handleResumeIntelligenceVersionsPost(docId, request, env, ctx);
      if (subAction === "export") return handleResumeIntelligenceExportPost(docId, request, env, ctx);
      if (subAction === "advisor") return handleResumeAdvisorPost(docId, request, env, ctx);
    }

    // Org Partner Keys, Partner Studio & Partner v1 API
    if (pathname === "/api/org/self-register") return handleOrgSelfRegisterPost(request, env, ctx);
    if (pathname === "/api/org/partner-keys") return handleOrgPartnerKeysPost(request, env, ctx);
    if (pathname === "/api/org/partner-studio/assessments") return handleOrgAssessmentsPost(request, env, ctx);
    if (pathname === "/api/org/partner-studio/launch") return handleOrgLaunchPost(request, env, ctx);
    if (pathname === "/api/org/partner-studio/cohorts") return handleOrgCohortsAndCsvPost(request, env, ctx, "cohorts");
    if (pathname === "/api/org/partner-studio/learners/import") return handleOrgCohortsAndCsvPost(request, env, ctx, "learners-import");
    if (pathname === "/api/org/partner-studio/webhooks") return handleOrgWebhooksPost(request, env, ctx);
    if (pathname === "/api/admin/partner-studio/provision") return handleAdminPartnerStudioProvisionPost(request, env, ctx);
    if (pathname === "/api/admin/partner-studio/templates") return handleAdminPartnerStudioTemplatesPost(request, env, ctx);
    if (pathname === "/api/admin/partner-studio/email-drafts") return handleAdminPartnerStudioEmailDraftsPost(request, env, ctx);
    if (pathname === "/api/partner/v1/resume-analyze") return handlePartnerV1ResumeAnalyzePost(request, env);
    if (pathname === "/api/partner/v1/learners") return handlePartnerV1Learners(request, env);
    if (pathname === "/api/partner/v1/cohorts") return handlePartnerV1Cohorts(request, env);
    if (pathname === "/api/partner/v1/assessment-templates") return handlePartnerV1AssessmentTemplates(request, env);
    if (pathname === "/api/partner/v1/assessments") return handlePartnerV1AssessmentsOrLaunch(request, env, "assessments");
    if (pathname === "/api/partner/v1/launch") return handlePartnerV1AssessmentsOrLaunch(request, env, "launch");
    if (pathname === "/api/partner/v1/webhooks") return handlePartnerV1Webhooks(request, env);
    const pubLaunchPostMatch = pathname.match(/^\/api\/org\/public\/([^/]+)\/launch$/);
    if (pubLaunchPostMatch) {
      return handlePublicPortalLaunch(decodeURIComponent(pubLaunchPostMatch[1]), request, env, ctx);
    }

    // VEYRAI RECALL, SHIFT & FORK POST endpoints
    if (pathname === "/api/recall/sync") {
      return handleRecallSyncPost(request, env, ctx);
    }
    if (pathname === "/api/recall/drill") {
      return handleRecallDrillPost(request, env, ctx);
    }
    if (pathname === "/api/shift/scenarios") {
      return handleShiftScenariosGetOrPost(request, env, ctx);
    }
    const shiftRespondMatch = pathname.match(/^\/api\/shift\/scenarios\/([^/]+)\/respond$/);
    if (shiftRespondMatch) {
      return handleShiftScenarioRespondPost(decodeURIComponent(shiftRespondMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/fork/experiments") {
      return handleForkExperimentsGetOrPost(request, env, ctx);
    }
    if (pathname === "/api/workforce/workflows") {
      return handleWorkforceWorkflowSavePost(request, env, ctx);
    }
    if (pathname === "/api/workforce/runs") {
      return handleWorkforceRunPost(request, env, ctx);
    }
    const wfApprovalMatch = pathname.match(/^\/api\/workforce\/approvals\/([^/]+)$/);
    if (wfApprovalMatch) {
      return handleWorkforceApprovalDecisionPost(decodeURIComponent(wfApprovalMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/workforce/interact") {
      return handleWorkforceInteractPost(request, env, ctx);
    }
    if (pathname === "/api/workforce/fork") {
      return handleWorkforceForkPost(request, env, ctx);
    }
    if (pathname === "/api/workforce/submit") {
      return handleWorkforceSubmitPost(request, env, ctx);
    }
    if (pathname === "/api/partner/v1/workforce/fork") {
      return handlePartnerV1WorkforceForkPost(request, env);
    }

    // VEYRAI DELTA POST endpoints
    if (pathname === "/api/delta/passport/share") {
      return handleDeltaSharePost(request, env, ctx);
    }
    if (pathname === "/api/delta/passport/credentials") {
      return handleDeltaCredentialCreatePost(request, env, ctx);
    }
    const deltaSessSubmitMatch = pathname.match(/^\/api\/delta\/sessions\/([^/]+)\/submit$/);
    if (deltaSessSubmitMatch) {
      return handleDeltaSessionSubmitPost(decodeURIComponent(deltaSessSubmitMatch[1]), request, env, ctx);
    }
    const deltaSessChallengeMatch = pathname.match(/^\/api\/delta\/sessions\/([^/]+)\/challenge$/);
    if (deltaSessChallengeMatch) {
      return handleDeltaSessionChallengePost(decodeURIComponent(deltaSessChallengeMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/org/delta/requirements") {
      return handleOrgDeltaRequirementsPost(request, env, ctx);
    }
    if (pathname === "/api/org/delta/plan") {
      return handleOrgDeltaPlanPost(request, env, ctx);
    }
    const orgDeltaRevMatch = pathname.match(/^\/api\/org\/delta\/evidence\/([^/]+)\/review$/);
    if (orgDeltaRevMatch) {
      return handleOrgDeltaEvidenceReviewPost(decodeURIComponent(orgDeltaRevMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/partner/v1/delta/requirements") {
      return handlePartnerV1DeltaRequirementsPost(request, env);
    }
    if (pathname === "/api/partner/v1/delta/plan") {
      return handlePartnerV1DeltaPlanPost(request, env);
    }
    const partnerDeltaPlanApproveMatch = pathname.match(/^\/api\/partner\/v1\/delta\/plan\/([^/]+)\/approve$/);
    if (partnerDeltaPlanApproveMatch) {
      return handlePartnerV1DeltaPlanApprovePost(decodeURIComponent(partnerDeltaPlanApproveMatch[1]), request, env);
    }
    if (pathname === "/api/partner/v1/delta/sessions") {
      return handlePartnerV1DeltaSessionCreatePost(request, env);
    }
    if (pathname === "/api/partner/v1/delta/consent") {
      return handlePartnerV1DeltaConsentPost(request, env);
    }
    if (pathname === "/api/admin/delta-analytics") {
      return handleAdminDeltaAnalyticsPost(request, env, ctx);
    }

    if (
      (pathname === "/api/payments/create-order" ||
        pathname.startsWith("/api/admin/")) &&
      !getCookie(request, SESSION_COOKIE)
    ) {
      return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
    }
  } else if (method === "PATCH") {
    const riAdvisorPatchMatch = pathname.match(/^\/api\/resume-intelligence\/([^/]+)\/advisor$/);
    if (riAdvisorPatchMatch) {
      return handleResumeAdvisorPatch(decodeURIComponent(riAdvisorPatchMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/admin/ai-control") return handleAdminAiControlPatch(request, env, ctx);
    if (pathname === "/api/admin/partner-studio/lifecycle") return handleAdminPartnerStudioLifecyclePatch(request, env, ctx);
    if (pathname === "/api/admin/partner-studio/free-plan") return handleAdminPartnerStudioFreePlanGetOrPatch(request, env, ctx);
    if (pathname === "/api/org/branding") return handleOrgBrandingPatch(request, env, ctx);
    if (pathname === "/api/org/features") return handleOrgFeaturesPatch(request, env, ctx);
    if (pathname === "/api/org/members") return handleOrgMembersEdgePatch(request, env, ctx);
    if (pathname === "/api/org/onboarding") return handleOrgOnboardingPatch(request, env, ctx);
    if (pathname === "/api/org/invitations") return handleOrgInvitationsPatch(request, env, ctx);
    if (pathname === "/api/admin/organisations") return handleAdminOrganisationPatch(request, env, ctx);
    if (pathname === "/api/admin/demos") return handleAdminDemosPatch(request, env, ctx);
    if (pathname === "/api/admin/pipeline") return handleAdminPipelinePatch(request, env, ctx);
    if (pathname === "/api/recall/privacy") return handleRecallPrivacyPatch(request, env, ctx);
  } else if (method === "DELETE") {
    const resumeDeleteMatch = pathname.match(/^\/api\/resumes\/([^/]+)$/);
    if (resumeDeleteMatch) {
      return handleResumeDetailEdgeGetOrDelete(decodeURIComponent(resumeDeleteMatch[1]), "DELETE", request, env, ctx);
    }
    const riDeleteMatch = pathname.match(/^\/api\/resume-intelligence\/([^/]+)$/);
    if (riDeleteMatch) {
      return handleResumeIntelligenceDelete(decodeURIComponent(riDeleteMatch[1]), request, env, ctx);
    }
    if (pathname === "/api/auth/sessions") return handleSessionsDelete(request, env, ctx);
    if (pathname === "/api/org/invitations") return handleOrgInvitationsDelete(request, env, ctx);
    const deltaShareDelMatch = pathname.match(/^\/api\/delta\/passport\/share\/([^/]+)$/);
    if (deltaShareDelMatch) {
      return handleDeltaShareRevokeDelete(decodeURIComponent(deltaShareDelMatch[1]), request, env, ctx);
    }
    const reportShareDelMatch = pathname.match(/^\/api\/interviews\/([^/]+)\/share\/([^/]+)$/);
    if (reportShareDelMatch) {
      return handleInterviewReportShareDelete(
        decodeURIComponent(reportShareDelMatch[1]),
        decodeURIComponent(reportShareDelMatch[2]),
        request,
        env,
        ctx
      );
    }
  }

  return null;
}

const EDGE_BOT_RE = /bot|crawler|spider|headless|puppeteer|playwright|lighthouse|slurp|curl|wget/i;

async function handleEdgeAnalyticsCollectPost(request: Request, env: EdgeEnv): Promise<Response> {
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") {
    return jsonResponse({ ok: true, respectedPrivacySignal: true }, 202, PRIVATE_NO_STORE_HEADERS);
  }
  const ua = request.headers.get("user-agent") || "";
  if (EDGE_BOT_RE.test(ua)) {
    return jsonResponse({ ok: true, filteredBot: true }, 202, PRIVATE_NO_STORE_HEADERS);
  }
  const coreSnap = getDomainMetricsSnapshot(env, "core_primary");
  if (coreSnap.quotaThreshold >= 90) {
    return jsonResponse({ ok: true, recorded: 0, shedUnderQuota: true }, 202, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getIsolatedAnalyticsSql(env) || getSql(env);
  if (!sql) return jsonResponse({ ok: true, recorded: 0 }, 200, PRIVATE_NO_STORE_HEADERS);

  try {
    const body = (await request.json().catch(() => null)) as
      | { items?: Array<{ metricType?: string; dimensionKey?: string }> }
      | { metricType?: string; dimensionKey?: string }
      | null;
    if (!body) return jsonResponse({ error: "Invalid payload" }, 400, PRIVATE_NO_STORE_HEADERS);

    const items = Array.isArray((body as any).items)
      ? (body as any).items.slice(0, 5)
      : [body as { metricType?: string; dimensionKey?: string }];

    const dateKey = getUtcDateKey();
    let recorded = 0;
    for (const item of items) {
      if (
        item.metricType !== "PAGE_VIEW" &&
        item.metricType !== "EVENT" &&
        item.metricType !== "SOURCE"
      ) {
        continue;
      }
      const dim = sanitizeClientBeaconDimension(item.metricType, String(item.dimensionKey || ""));
      if (!dim) continue;
      await sql(
        `INSERT INTO "SiteAnalyticsDaily" ("id", "dateKey", "metricType", "dimensionKey", "count", "updatedAt")
         VALUES ($1, $2, $3, $4, 1, NOW())
         ON CONFLICT ("dateKey", "metricType", "dimensionKey")
         DO UPDATE SET "count" = "SiteAnalyticsDaily"."count" + 1, "updatedAt" = NOW()`,
        [generateId("ana"), dateKey, item.metricType, dim]
      ).catch(() => null);
      recorded++;
    }
    return jsonResponse({ ok: true, recorded }, 200, PRIVATE_NO_STORE_HEADERS);
  } catch {
    return jsonResponse({ ok: true, recorded: 0 }, 200, PRIVATE_NO_STORE_HEADERS);
  }
}
