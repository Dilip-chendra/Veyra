import { db, ensureDatabaseSchema } from "../db.ts";
import { Prisma } from "@prisma/client";
import {
  DELETED_JOB_STATUSES,
  getJobAvailabilityState,
  invalidateJobCaches,
  isJobAcceptingApplications,
  isJobDeletedRecord,
  isJobPublicDetailVisible,
  registerJobCachePurgeHook,
} from "./jobCacheService.ts";
import {
  normalizeJobFilters,
  buildSearchCondition,
  buildLocationCondition,
  buildExperienceCondition,
  buildCategoryCondition,
  buildEmploymentTypeCondition,
  calculateJobRelevance,
} from "./jobSearchHelpers.ts";

export interface JobFilters {
  search?: string;
  q?: string;
  category?: string;
  workMode?: string;
  employmentType?: string;
  type?: string;
  experienceLevel?: string;
  experience?: string;
  exp?: string;
  location?: string;
  loc?: string;
  companySlug?: string;
  company?: string;
  hasReferral?: boolean | string;
  referral?: boolean | string;
  sortBy?: "newest" | "deadline" | "popular";
  sort?: "newest" | "deadline" | "popular";
  page?: number | string;
  limit?: number | string;
}

async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    const code = err?.code || "";
    const msg = String(err?.message || "");
    const isTransient =
      code === "P1001" ||
      code === "P1017" ||
      code === "P2024" ||
      /ECONNRESET|ETIMEDOUT|Can't reach database|Connection terminated/i.test(msg);
    if (!isTransient) throw err;
    await new Promise((r) => setTimeout(r, 200));
    return fn();
  }
}

const JOB_FACETS_TTL_MS = 45_000;
let cachedJobFacets: {
  expiresAt: number;
  categories: any[];
  totalCompanies: number;
  activeCompanies: Array<{ id: string; name: string; slug: string; jobCount: number }>;
} | null = null;

registerJobCachePurgeHook(() => {
  cachedJobFacets = null;
});

export class JobService {
  /**
   * Search and filter published jobs with server-side pagination, relevance ranking,
   * range-overlap experience matching, and dynamic database category counts.
   */
  public static async getPublishedJobs(rawFilters: JobFilters = {}) {
    const filters = normalizeJobFilters(rawFilters);
    const page = filters.page;
    const limit = filters.limit;
    const skip = (page - 1) * limit;
    const now = new Date();

    const conditions: Prisma.JobWhereInput[] = [
      { status: "PUBLISHED" },
      { deletedAt: null },
      {
        OR: [
          { applicationDeadline: null },
          { applicationDeadline: { gte: now } },
        ],
      },
    ];

    let searchTokens: string[] = [];
    let searchRaw = "";

    if (filters.search) {
      const searchRes = buildSearchCondition(filters.search);
      conditions.push(searchRes.where);
      searchTokens = searchRes.tokens;
      searchRaw = searchRes.raw;
    }

    if (filters.location) {
      conditions.push(buildLocationCondition(filters.location));
    }

    if (filters.category) {
      conditions.push(buildCategoryCondition(filters.category));
    }

    if (filters.companySlug) {
      conditions.push({ company: { slug: filters.companySlug } });
    }

    if (filters.workMode && filters.workMode !== "ALL") {
      conditions.push({ workMode: filters.workMode });
    }

    if (filters.employmentType && filters.employmentType !== "ALL") {
      conditions.push(buildEmploymentTypeCondition(filters.employmentType));
    }

    if (filters.experienceLevel && filters.experienceLevel !== "ALL") {
      conditions.push(buildExperienceCondition(filters.experienceLevel));
    }

    if (filters.hasReferral) {
      conditions.push({ hasReferral: true });
    }

    const where: Prisma.JobWhereInput = conditions.length === 1 ? conditions[0] : { AND: conditions };

    // Relations to select
    const include = {
      company: {
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          verified: true,
          headquarters: true,
        },
      },
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          icon: true,
        },
      },
    };

    let total = 0;
    let paginatedJobs: any[] = [];

    // When text search is active with default sort ("newest"), rank by multi-keyword relevance score
    const executeQuery = async () => {
      if (filters.search && filters.sortBy === "newest") {
        const allMatches = await db.job.findMany({
          where,
          include,
        });

        total = allMatches.length;

        const scored = allMatches.map((j) => ({
          job: j,
          score: calculateJobRelevance(j, searchRaw, searchTokens),
        }));

        scored.sort((a, b) => {
          if (b.score !== a.score) {
            return b.score - a.score;
          }
          return new Date(b.job.createdAt).getTime() - new Date(a.job.createdAt).getTime();
        });

        paginatedJobs = scored.slice(skip, skip + limit).map((s) => s.job);
      } else {
        let orderBy: Prisma.JobOrderByWithRelationInput[] = [{ createdAt: "desc" }];
        if (filters.sortBy === "deadline") {
          orderBy = [
            { applicationDeadline: { sort: "asc", nulls: "last" } },
            { createdAt: "desc" },
          ];
        } else if (filters.sortBy === "popular") {
          orderBy = [
            { viewCount: "desc" },
            { applyClickCount: "desc" },
            { createdAt: "desc" },
          ];
        }

        const [count, dbJobs] = await Promise.all([
          db.job.count({ where }),
          db.job.findMany({
            where,
            skip,
            take: limit,
            orderBy,
            include,
          }),
        ]);

        total = count;
        paginatedJobs = dbJobs;
      }
    };

    try {
      await withTransientRetry(executeQuery);
    } catch (err: any) {
      if (err?.code === "P2022") {
        console.warn("[JobService] Schema column missing (P2022). Self-healing database schema...");
        await ensureDatabaseSchema().catch(() => {});
        await executeQuery();
      } else {
        throw err;
      }
    }

    // Reuse short-lived in-process facet cache (purged immediately via invalidateJobCaches on any job mutation)
    const nowMs = Date.now();
    if (cachedJobFacets && cachedJobFacets.expiresAt > nowMs) {
      return {
        jobs: paginatedJobs,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        categories: cachedJobFacets.categories,
        totalCompanies: cachedJobFacets.totalCompanies,
        activeCompanies: cachedJobFacets.activeCompanies,
      };
    }

    // Calculate dynamic, live category facet counts directly from database
    const rawCategories = await db.jobCategory.findMany({
      orderBy: { order: "asc" },
    });

    const [categories, totalCompanies, activeCompaniesRaw] = await Promise.all([
      Promise.all(
        rawCategories.map(async (c) => {
          const catCount = await db.job.count({
            where: {
              AND: [
                { status: "PUBLISHED" },
                { deletedAt: null },
                { OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }] },
                buildCategoryCondition(c.slug),
              ],
            },
          });
          return {
            id: c.id,
            name: c.name,
            slug: c.slug,
            icon: c.icon,
            order: c.order,
            _count: { jobs: catCount },
          };
        })
      ),
      db.company.count({ where: { verified: true } }),
      db.company.findMany({
        where: {
          jobs: {
            some: {
              status: "PUBLISHED",
              deletedAt: null,
              OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
            },
          },
        },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: {
            select: {
              jobs: {
                where: {
                  status: "PUBLISHED",
                  deletedAt: null,
                  OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
                },
              },
            },
          },
        },
        orderBy: { name: "asc" },
        take: 100,
      }).catch(() => []),
    ]);

    const activeCompanies = activeCompaniesRaw
      .filter((c) => c._count.jobs > 0)
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        jobCount: c._count.jobs,
      }));

    cachedJobFacets = {
      expiresAt: Date.now() + JOB_FACETS_TTL_MS,
      categories,
      totalCompanies,
      activeCompanies,
    };

    return {
      jobs: paginatedJobs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      categories,
      totalCompanies,
      activeCompanies,
    };
  }

  /**
   * Fetch single job by slug or ID with strict lifecycle visibility,
   * related jobs, and sanitized employer contact fields for paused/closed roles.
   */
  public static async getJobBySlug(
    slugOrId: string,
    userId?: string | null,
    options?: { includeNonPublic?: boolean }
  ) {
    const identifier = (slugOrId || "").trim();
    if (!identifier) return null;

    if (!options?.includeNonPublic) {
      const deletedSlug = await db.deletedJobSlug
        .findUnique({ where: { slug: identifier } })
        .catch(() => null);
      if (deletedSlug) return null;
    }

    let job: any = null;
    const findJob = async () => {
      return db.job.findFirst({
        where: {
          OR: [{ slug: identifier }, { id: identifier }],
        },
        include: {
          company: true,
          category: true,
        },
      });
    };

    try {
      job = await withTransientRetry(findJob);
    } catch (err: any) {
      if (err?.code === "P2022") {
        console.warn("[JobService getJobBySlug] Schema column missing (P2022). Self-healing database schema...");
        await ensureDatabaseSchema().catch(() => {});
        job = await findJob();
      } else {
        throw err;
      }
    }

    if (!job) return null;

    if (!options?.includeNonPublic && !isJobPublicDetailVisible(job)) {
      return null;
    }

    const availability = getJobAvailabilityState(job);
    const sanitizedJob =
      options?.includeNonPublic || availability.canAcceptApplications
        ? job
        : {
            ...job,
            applicationUrl: null,
            applicationEmail: null,
            referralNote: null,
          };

    // Fetch related jobs in the same category or company (strictly live PUBLISHED & non-deleted)
    const now = new Date();
    const relatedJobs = await db.job.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        id: { not: job.id },
        AND: [
          {
            OR: [
              { applicationDeadline: null },
              { applicationDeadline: { gte: now } },
            ],
          },
          {
            OR: [{ categoryId: job.categoryId }, { companyId: job.companyId }],
          },
        ],
      },
      take: 4,
      orderBy: { createdAt: "desc" },
      include: {
        company: {
          select: {
            name: true,
            slug: true,
            logoUrl: true,
          },
        },
        category: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    });

    // Check user-specific states if logged in
    let isSaved = false;
    let applicationStatus: string | null = null;

    if (userId) {
      const [saved, application] = await Promise.all([
        db.savedJob.findUnique({
          where: {
            userId_jobId: {
              userId,
              jobId: job.id,
            },
          },
        }),
        db.jobApplication.findUnique({
          where: {
            userId_jobId: {
              userId,
              jobId: job.id,
            },
          },
        }),
      ]);

      isSaved = Boolean(saved);
      applicationStatus = application?.status || null;
    }

    return {
      job: sanitizedJob,
      relatedJobs,
      isSaved,
      applicationStatus,
    };
  }

  public static isBotUserAgent(userAgent?: string | null): boolean {
    if (!userAgent) return false;
    const ua = userAgent.toLowerCase();
    const botPatterns = [
      "bot", "crawler", "spider", "crawling", "googlebot", "bingbot", "slurp",
      "duckduckbot", "baiduspider", "yandexbot", "sogou", "exabot", "facebot",
      "facebookexternalhit", "ia_archiver", "twitterbot", "linkedinbot",
      "pinterest", "slackbot", "telegrambot", "whatsapp", "discordbot",
      "semrush", "ahrefsbot", "mj12bot", "dotbot", "petalbot", "bytespider",
      "lighthouse", "chrome-lighthouse", "pagespeed", "headlesschrome",
      "phantomjs", "selenium", "puppeteer", "playwright", "curl", "wget",
      "python-requests", "postmanruntime", "insomnia", "axios", "undici",
      "node-fetch", "got/"
    ];
    return botPatterns.some((pattern) => ua.includes(pattern));
  }

  /**
   * Record qualified genuine candidate view with 30-minute deduplication
   */
  public static async recordQualifiedView(params: {
    slug: string;
    userId?: string | null;
    anonymousVisitorId?: string | null;
    userAgent?: string | null;
    ipHash?: string | null;
    isAdmin?: boolean;
    isPrefetch?: boolean;
    durationMs?: number;
  }): Promise<{ counted: boolean; reason?: string }> {
    const { slug, userId, anonymousVisitorId, userAgent, ipHash, isAdmin, isPrefetch, durationMs } = params;

    // Filter bots
    if (this.isBotUserAgent(userAgent)) {
      return { counted: false, reason: "BOT_FILTERED" };
    }

    // Filter prefetch requests
    if (isPrefetch) {
      return { counted: false, reason: "PREFETCH_IGNORED" };
    }

    // Filter admin / founder preview sessions
    if (isAdmin) {
      return { counted: false, reason: "ADMIN_PREVIEW_EXCLUDED" };
    }

    // Candidate must have viewed the page for at least 1.5 seconds if duration provided
    if (durationMs !== undefined && durationMs < 1500) {
      return { counted: false, reason: "BOUNCE_TOO_FAST" };
    }

    const job = await db.job.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      select: { id: true, status: true, deletedAt: true },
    });

    if (!job || isJobDeletedRecord(job) || job.status !== "PUBLISHED") {
      return { counted: false, reason: "JOB_NOT_PUBLISHED" };
    }

    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    // Deduplication check: check if this user or anonymous visitor viewed this job in the past 30 minutes
    const dedupeConditions: any[] = [];
    if (userId) {
      dedupeConditions.push({ userId });
    }
    if (anonymousVisitorId) {
      dedupeConditions.push({ anonymousVisitorId });
    }

    if (dedupeConditions.length > 0) {
      const recentView = await db.jobView.findFirst({
        where: {
          jobId: job.id,
          viewedAt: { gte: thirtyMinutesAgo },
          OR: dedupeConditions,
        },
      });

      if (recentView) {
        return { counted: false, reason: "DEDUPLICATED_30_MIN" };
      }
    }

    // Atomic transaction: increment counter and create view record
    await db.$transaction([
      db.job.update({
        where: { id: job.id },
        data: { viewCount: { increment: 1 } },
      }),
      db.jobView.create({
        data: {
          jobId: job.id,
          userId: userId || null,
          anonymousVisitorId: anonymousVisitorId || null,
          userAgent: userAgent ? userAgent.substring(0, 500) : null,
          ipHash: ipHash || null,
        },
      }),
    ]);

    return { counted: true };
  }

  /**
   * Record outbound apply click with deduplication and bot filtering
   */
  public static async recordApplyClick(
    slug: string,
    meta?: {
      userId?: string | null;
      anonymousVisitorId?: string | null;
      userAgent?: string | null;
      isAdmin?: boolean;
      isPrefetch?: boolean;
    }
  ): Promise<{ counted: boolean }> {
    if (meta?.isPrefetch || this.isBotUserAgent(meta?.userAgent) || meta?.isAdmin) {
      return { counted: false };
    }

    const job = await db.job.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      select: { id: true, status: true, deletedAt: true, applicationDeadline: true },
    });

    if (!job || isJobDeletedRecord(job) || !isJobAcceptingApplications(job)) {
      return { counted: false };
    }

    await db.job.update({
      where: { id: job.id },
      data: { applyClickCount: { increment: 1 } },
    });

    return { counted: true };
  }

  /**
   * Toggle save / bookmark for authenticated user
   */
  public static async toggleSaveJob(userId: string, jobId: string) {
    const existing = await db.savedJob.findUnique({
      where: {
        userId_jobId: {
          userId,
          jobId,
        },
      },
    });

    if (existing) {
      await db.savedJob.delete({
        where: { id: existing.id },
      });
      return { saved: false, message: "Job removed from saved list" };
    } else {
      await db.savedJob.create({
        data: {
          userId,
          jobId,
        },
      });
      return { saved: true, message: "Job saved successfully" };
    }
  }

  /**
   * Track application or update application status
   */
  public static async trackApplication(
    userId: string,
    jobId: string,
    data: {
      status?: string;
      notes?: string;
      method?: string;
    }
  ) {
    const status = data.status || "APPLIED";
    const method = data.method || "EXTERNAL_TRACKED";

    return await db.jobApplication.upsert({
      where: {
        userId_jobId: {
          userId,
          jobId,
        },
      },
      update: {
        status,
        notes: data.notes !== undefined ? data.notes : undefined,
        updatedAt: new Date(),
      },
      create: {
        userId,
        jobId,
        status,
        method,
        notes: data.notes || "",
        appliedAt: new Date(),
      },
      include: {
        job: {
          include: {
            company: true,
          },
        },
      },
    });
  }

  /**
   * Fetch student's career portfolio (saved jobs + applications)
   */
  public static async getStudentPortfolio(userId: string) {
    const [savedJobs, applications] = await Promise.all([
      db.savedJob.findMany({
        where: {
          userId,
          job: {
            deletedAt: null,
            status: { notIn: [...DELETED_JOB_STATUSES, "DRAFT"] },
          },
        },
        orderBy: { createdAt: "desc" },
        include: {
          job: {
            include: {
              company: true,
              category: true,
            },
          },
        },
      }),
      db.jobApplication.findMany({
        where: {
          userId,
          job: {
            deletedAt: null,
            status: { notIn: [...DELETED_JOB_STATUSES, "DRAFT"] },
          },
        },
        orderBy: { updatedAt: "desc" },
        include: {
          job: {
            include: {
              company: true,
              category: true,
            },
          },
        },
      }),
    ]);

    const validSaved = savedJobs.filter((s) => Boolean(s.job));
    const validApps = applications.filter((a) => Boolean(a.job));

    return {
      savedJobs: validSaved.map((s) => ({
        id: s.id,
        savedAt: s.createdAt,
        job: s.job,
        ...(s.job ? {
          title: s.job.title,
          slug: s.job.slug,
          location: s.job.location,
          workMode: s.job.workMode,
          salaryRange: s.job.salaryRange,
          company: s.job.company,
        } : {}),
      })),
      applications: validApps.map((a) => ({
        id: a.id,
        status: a.status,
        method: a.method,
        notes: a.notes,
        appliedAt: a.appliedAt,
        updatedAt: a.updatedAt,
        job: a.job,
        ...(a.job ? {
          title: a.job.title,
          slug: a.job.slug,
          company: a.job.company,
        } : {}),
      })),
      stats: {
        totalSaved: validSaved.length,
        totalApplied: validApps.filter((a) => a.status === "APPLIED").length,
        underReview: validApps.filter((a) => a.status === "UNDER_REVIEW" || a.status === "SHORTLISTED").length,
        interviewScheduled: validApps.filter((a) => a.status === "INTERVIEW_SCHEDULED").length,
      },
    };
  }

  /**
   * Generate structured AI preparation plan tailored specifically to a job
   */
  public static async getJobPreparationPlan(slug: string) {
    const deletedSlug = await db.deletedJobSlug
      .findUnique({ where: { slug } })
      .catch(() => null);
    if (deletedSlug) return null;

    const job = await db.job.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      include: { company: true, category: true },
    });

    if (!job || !isJobPublicDetailVisible(job)) return null;

    let skills: string[] = [];
    try {
      skills = JSON.parse(job.requiredSkills || "[]");
    } catch {
      skills = [];
    }

    let tools: string[] = [];
    try {
      tools = JSON.parse(job.toolsAndTechnologies || "[]");
    } catch {
      tools = [];
    }

    // Role-specific targeted preparation roadmap
    const roadmap = [
      {
        step: 1,
        title: "Language & Foundational Competencies",
        focus: `Master core language semantics and runtime behaviors in ${skills.slice(0, 3).join(", ") || "primary language"}.`,
        tasks: [
          `Review memory model, garbage collection, and concurrency primitives in ${skills[0] || "primary language"}.`,
          "Brush up on Object-Oriented Design principles and SOLID architecture.",
          "Practice articulating time and space complexity aloud for each algorithm.",
        ],
        estimatedTime: "2 - 3 Days",
      },
      {
        step: 2,
        title: "Algorithmic Drills & Data Structures",
        focus: `Practice role-specific problem patterns expected at ${job.company.name}.`,
        tasks: [
          "Arrays, Two Pointers, Sliding Window, and Hash Maps.",
          "Trees, Graph Traversals (BFS/DFS), and Topological Sort.",
          "Dynamic Programming state transitions and recursion memoization.",
        ],
        estimatedTime: "3 - 5 Days",
      },
      {
        step: 3,
        title: "System & Architecture Calibration",
        focus: job.experienceLevel === "FRESHER"
          ? "Database schema design, indexing, ACID transactions, and RESTful API design."
          : "Distributed message queues, caching strategies, horizontal partitioning, and failure domain mitigation.",
        tasks: [
          "Design scalable REST/gRPC endpoints with rate limiting and idempotency.",
          "Relational vs NoSQL database trade-offs and query optimization.",
          "Walk through edge failure cases (network partition, deadlocks, cascade failures).",
        ],
        estimatedTime: "3 - 4 Days",
      },
      {
        step: 4,
        title: "Job-Specific AI Mock Interview Simulation",
        focus: `Live adaptive sparring with Veyrai's AI Interviewer calibrated to ${job.title} at ${job.company.name}.`,
        tasks: [
          "Sub-200ms real-time conversational technical sparring.",
          "Live in-browser code execution under verbal scrutiny.",
          "Instant rubric evaluation score and architectural improvement roadmap.",
        ],
        estimatedTime: "30 - 45 Minutes",
      },
    ];

    const sampleQuestions = [
      `How would you structure a low-latency service in ${skills[0] || "your language"} to handle unexpected traffic spikes without dropping requests?`,
      `In ${job.company.name}'s architectural scale, how do you handle data consistency between primary storage and cache when cache updates fail?`,
      `Walk me through an edge-case bug you encountered in a recent project. How did you diagnose and defend your fix?`,
      `How do you design a database schema for high read throughput while maintaining atomic consistency?`,
    ];

    return {
      job: {
        id: job.id,
        title: job.title,
        slug: job.slug,
        companyName: job.company.name,
        companySlug: job.company.slug,
        experienceLevel: job.experienceLevel,
        skills,
        tools,
      },
      roadmap,
      sampleQuestions,
      recommendedRole: job.title,
      suggestedDurationMinutes: 30,
      suggestedDifficulty: job.experienceLevel === "FRESHER" ? "MEDIUM" : "HARD",
    };
  }

  /**
   * Submit a job to the moderation queue
   */
  public static async submitJob(data: {
    submitterName: string;
    submitterEmail: string;
    submitterRole: string;
    companyName: string;
    jobTitle: string;
    jobCategory: string;
    location: string;
    workMode: string;
    employmentType: string;
    experience: string;
    salary?: string;
    applicationUrl: string;
    jobDescription: string;
    skills?: string[];
    hasReferral?: boolean;
    referralNote?: string;
  }) {
    return await db.jobSubmission.create({
      data: {
        submitterName: data.submitterName.trim(),
        submitterEmail: data.submitterEmail.trim().toLowerCase(),
        submitterRole: data.submitterRole.trim(),
        companyName: data.companyName.trim(),
        jobTitle: data.jobTitle.trim(),
        jobCategory: data.jobCategory.trim(),
        location: data.location.trim(),
        workMode: data.workMode || "ONSITE",
        employmentType: data.employmentType || "FULL_TIME",
        experience: data.experience || "Fresher",
        salary: data.salary?.trim() || null,
        applicationUrl: data.applicationUrl.trim(),
        jobDescription: data.jobDescription.trim(),
        skills: JSON.stringify(data.skills || []),
        hasReferral: Boolean(data.hasReferral),
        referralNote: data.referralNote?.trim() || null,
        status: "PENDING",
      },
    });
  }

  /**
   * Report an expired or broken job listing
   */
  public static async reportJob(slug: string, data: { reason: string; details?: string; reporterEmail?: string; userId?: string }) {
    const job = await db.job.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
    });
    if (!job || !isJobPublicDetailVisible(job)) {
      const err: any = new Error("Job not found");
      err.statusCode = 404;
      throw err;
    }

    return await db.jobReport.create({
      data: {
        jobId: job.id,
        reason: data.reason,
        details: data.details || null,
        reporterEmail: data.reporterEmail || null,
        userId: data.userId || null,
        status: "PENDING",
      },
    });
  }

  /**
   * Transactionally delete a job (soft delete to DELETED state, or permanent removal with 404 tombstone),
   * invalidate all related application/API/route caches, notify search indexing, and write audit logs.
   * Repeated delete requests on an already-deleted job are safely idempotent.
   */
  public static async deleteJobTransactional(params: {
    idOrSlug: string;
    actorUserId: string;
    actorEmail: string;
    permanent?: boolean;
  }): Promise<{
    found: boolean;
    alreadyDeleted: boolean;
    mode: "deleted" | "permanent";
    job?: any;
    invalidated?: { paths: string[]; tags: string[] };
  }> {
    const { idOrSlug, actorUserId, actorEmail, permanent = false } = params;
    const identifier = (idOrSlug || "").trim();

    const txResult = await db.$transaction(async (tx) => {
      const job = await tx.job.findFirst({
        where: { OR: [{ id: identifier }, { slug: identifier }] },
        include: {
          company: { select: { slug: true } },
          category: { select: { slug: true } },
        },
      });

      if (!job) {
        const priorAudit = await tx.adminAuditLog.findFirst({
          where: {
            targetType: "JOB",
            targetId: identifier,
            action: { in: ["PERMANENT_DELETE_JOB", "DELETE_JOB", "TRASH_JOB"] },
          },
          orderBy: { createdAt: "desc" },
        });
        const priorTombstone = await tx.deletedJobSlug
          .findUnique({ where: { slug: identifier } })
          .catch(() => null);

        if (priorAudit || priorTombstone) {
          return {
            found: true,
            alreadyDeleted: true,
            mode: "permanent" as const,
            job: null,
            slug: priorTombstone?.slug || identifier,
            categorySlug: null,
            companySlug: null,
            extraCategorySlugs: [] as string[],
          };
        }

        return {
          found: false,
          alreadyDeleted: false,
          mode: (permanent ? "permanent" : "deleted") as "deleted" | "permanent",
          job: null,
          slug: null,
          categorySlug: null,
          companySlug: null,
          extraCategorySlugs: [] as string[],
        };
      }

      let extraCategorySlugs: string[] = [];
      try {
        const parsedCats = JSON.parse(job.categories || "[]");
        if (Array.isArray(parsedCats)) {
          extraCategorySlugs = parsedCats.map((c: any) => c?.slug).filter(Boolean);
        }
      } catch {}

      const now = new Date();

      if (permanent) {
        await Promise.all([
          tx.deletedJobSlug.upsert({
            where: { slug: job.slug },
            create: {
              slug: job.slug,
              jobTitle: job.title,
              reason: "PERMANENTLY_REMOVED",
              deletedAt: now,
            },
            update: {
              deletedAt: now,
              reason: "PERMANENTLY_REMOVED",
            },
          }),
          tx.jobSlugRedirect.deleteMany({
            where: { OR: [{ fromSlug: job.slug }, { toSlug: job.slug }] },
          }),
          tx.referralPassRequest.updateMany({
            where: { jobId: job.id },
            data: { jobId: null },
          }),
          tx.jobView.deleteMany({ where: { jobId: job.id } }),
          tx.savedJob.deleteMany({ where: { jobId: job.id } }),
          tx.jobApplication.deleteMany({ where: { jobId: job.id } }),
          tx.jobReport.deleteMany({ where: { jobId: job.id } }),
        ]);

        await tx.job.delete({ where: { id: job.id } });

        await tx.adminAuditLog.create({
          data: {
            adminUserId: actorUserId,
            adminEmail: actorEmail,
            action: "PERMANENT_DELETE_JOB",
            targetType: "JOB",
            targetId: job.id,
            metadata: JSON.stringify({ slug: job.slug, previousStatus: job.status }),
          },
        });

        return {
          found: true,
          alreadyDeleted: false,
          mode: "permanent" as const,
          job: null,
          slug: job.slug,
          id: job.id,
          categorySlug: job.category?.slug || null,
          companySlug: job.company?.slug || null,
          extraCategorySlugs,
        };
      }

      // Soft Delete: Idempotent check
      if (isJobDeletedRecord(job) && job.status === "DELETED" && job.deletedAt) {
        return {
          found: true,
          alreadyDeleted: true,
          mode: "deleted" as const,
          job,
          id: job.id,
          slug: job.slug,
          categorySlug: job.category?.slug || null,
          companySlug: job.company?.slug || null,
          extraCategorySlugs,
        };
      }

      const [updated] = await Promise.all([
        tx.job.update({
          where: { id: job.id },
          data: {
            status: "DELETED",
            deletedAt: job.deletedAt || now,
            deletedBy: job.deletedBy || actorUserId,
          },
        }),
        tx.deletedJobSlug.upsert({
          where: { slug: job.slug },
          create: {
            slug: job.slug,
            jobTitle: job.title,
            reason: "SOFT_DELETED",
            deletedAt: now,
          },
          update: {
            deletedAt: now,
            reason: "SOFT_DELETED",
          },
        }),
        tx.jobSlugRedirect.deleteMany({
          where: { toSlug: job.slug },
        }),
        tx.adminAuditLog.create({
          data: {
            adminUserId: actorUserId,
            adminEmail: actorEmail,
            action: "DELETE_JOB",
            targetType: "JOB",
            targetId: job.id,
            metadata: JSON.stringify({ slug: job.slug, previousStatus: job.status, deletedAt: now.toISOString() }),
          },
        }),
      ]);

      return {
        found: true,
        alreadyDeleted: false,
        mode: "deleted" as const,
        job: updated,
        id: job.id,
        slug: job.slug,
        categorySlug: job.category?.slug || null,
        companySlug: job.company?.slug || null,
        extraCategorySlugs,
      };
    }, { maxWait: 10000, timeout: 20000 });

    if (!txResult.found) {
      return { found: false, alreadyDeleted: false, mode: permanent ? "permanent" : "deleted" };
    }

    const invalidated = await invalidateJobCaches({
      id: (txResult as any).id || identifier,
      slug: txResult.slug,
      categorySlug: txResult.categorySlug,
      companySlug: txResult.companySlug,
      extraCategorySlugs: txResult.extraCategorySlugs,
      reason: permanent ? "PERMANENT_DELETE_JOB" : "DELETE_JOB",
    });

    if (txResult.slug && !txResult.alreadyDeleted) {
      const { GoogleIndexingService } = await import("./googleIndexingService.ts");
      GoogleIndexingService.notifyJobDeleted(txResult.slug).catch(() => {});
    }

    return {
      found: true,
      alreadyDeleted: txResult.alreadyDeleted,
      mode: txResult.mode,
      job: txResult.job,
      invalidated,
    };
  }

  /**
   * Admin: List all jobs with filters & counts
   */
  public static async getAdminJobs(params: { status?: string; search?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.JobWhereInput = {};
    if (params.status === "TRASH" || params.status === "DELETED") {
      where.OR = [
        { status: { in: [...DELETED_JOB_STATUSES] } },
        { deletedAt: { not: null } },
      ];
    } else if (params.status && params.status !== "ALL") {
      where.status = params.status;
      where.deletedAt = null;
    } else {
      where.status = { notIn: [...DELETED_JOB_STATUSES] };
      where.deletedAt = null;
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      const searchOr = [
        { title: { contains: q, mode: "insensitive" as const } },
        { company: { name: { contains: q, mode: "insensitive" as const } } },
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchOr }];
        delete where.OR;
      } else {
        where.OR = searchOr;
      }
    }

    let total = 0;
    let jobs: any[] = [];
    let statusCounts: number[] = [];

    const fetchAdminData = async () => {
      const [t, j, sc] = await Promise.all([
        db.job.count({ where }),
        db.job.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: "desc" },
          include: {
            company: true,
            category: true,
            _count: {
              select: {
                applications: true,
                savedBy: true,
                views: true,
                reports: true,
              },
            },
          },
        }),
        Promise.all([
          db.job.count({ where: { deletedAt: null, status: { notIn: [...DELETED_JOB_STATUSES] } } }),
          db.job.count({ where: { deletedAt: null, status: "PUBLISHED" } }),
          db.job.count({ where: { deletedAt: null, status: "DRAFT" } }),
          db.job.count({ where: { deletedAt: null, status: { in: ["CLOSED", "EXPIRED"] } } }),
          db.job.count({ where: { deletedAt: null, status: "ARCHIVED" } }),
          db.job.count({
            where: {
              OR: [
                { status: { in: [...DELETED_JOB_STATUSES] } },
                { deletedAt: { not: null } },
              ],
            },
          }),
          db.jobSubmission.count({ where: { status: "PENDING" } }),
          db.jobReport.count({ where: { status: "PENDING" } }),
          db.job.count({ where: { deletedAt: null, status: "PAUSED" } }),
        ]),
      ]);
      total = t;
      jobs = j;
      statusCounts = sc;
    };

    try {
      await fetchAdminData();
    } catch (err: any) {
      if (err?.code === "P2022") {
        console.warn("[JobService getAdminJobs] Schema column missing (P2022). Self-healing database schema...");
        await ensureDatabaseSchema().catch(() => {});
        await fetchAdminData();
      } else {
        throw err;
      }
    }

    return {
      jobs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      metrics: {
        totalJobs: statusCounts[0],
        publishedJobs: statusCounts[1],
        draftJobs: statusCounts[2],
        expiredJobs: statusCounts[3],
        closedJobs: statusCounts[3],
        archivedJobs: statusCounts[4],
        trashJobs: statusCounts[5],
        pendingSubmissions: statusCounts[6],
        pendingReports: statusCounts[7],
        pausedJobs: statusCounts[8] ?? 0,
      },
    };
  }

  /**
   * Admin: Real Analytics aggregation
   */
  public static async getAdminJobAnalytics() {
    const [
      totalJobs,
      activeJobs,
      expiredJobs,
      totalViews,
      totalApplyClicks,
      totalSaved,
      totalApplications,
      pendingSubmissions,
      pendingReports,
      topJobs,
      categories,
    ] = await Promise.all([
      db.job.count({ where: { deletedAt: null, status: { notIn: [...DELETED_JOB_STATUSES] } } }),
      db.job.count({ where: { deletedAt: null, status: "PUBLISHED" } }),
      db.job.count({ where: { deletedAt: null, status: { in: ["CLOSED", "EXPIRED"] } } }),
      db.jobView.count(),
      db.job.aggregate({ where: { deletedAt: null, status: { notIn: [...DELETED_JOB_STATUSES] } }, _sum: { applyClickCount: true } }),
      db.savedJob.count(),
      db.jobApplication.count(),
      db.jobSubmission.count({ where: { status: "PENDING" } }),
      db.jobReport.count({ where: { status: "PENDING" } }),
      db.job.findMany({
        where: { deletedAt: null, status: "PUBLISHED" },
        take: 5,
        orderBy: { viewCount: "desc" },
        select: {
          id: true,
          title: true,
          slug: true,
          viewCount: true,
          applyClickCount: true,
          company: { select: { name: true } },
        },
      }),
      db.jobCategory.findMany({
        include: {
          _count: {
            select: {
              jobs: {
                where: { deletedAt: null, status: "PUBLISHED" },
              },
            },
          },
        },
      }),
    ]);

    return {
      totalJobs,
      activeJobs,
      expiredJobs,
      totalViews,
      totalApplyClicks: totalApplyClicks._sum.applyClickCount || 0,
      totalSaved,
      totalApplications,
      pendingSubmissions,
      pendingReports,
      topJobs,
      categories: categories.map((c) => ({
        name: c.name,
        slug: c.slug,
        jobCount: c._count.jobs,
      })),
    };
  }
}
