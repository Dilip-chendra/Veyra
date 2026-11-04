import { db } from "../db.ts";
import { LaunchOfferService } from "./launchOfferService";

export interface ReferralPassEligibilityResult {
  isEligible: boolean;
  reason: "PURCHASE_VERIFIED" | "NO_PAID_PURCHASE" | "REFUNDED_PURCHASE" | "USER_NOT_FOUND" | "LAUNCH_OFFER_ACTIVE";
  qualifyingOrderId?: string;
  qualifyingPaidAt?: Date;
  qualifyingAmount?: number;
  qualifyingProductId?: string;
  userMessage: string;
  campaignName?: string;
  badgeText?: string;
}

export interface SubmitReferralPassParams {
  userId: string;
  jobId?: string;
  companyName?: string;
  targetRole?: string;
  fullName: string;
  email: string;
  experienceLevel: string;
  resumeUrl: string;
  portfolioUrl?: string;
  skills?: string[];
  additionalNotes?: string;
}

export class ReferralPassService {
  /**
   * Evaluates whether a user is eligible for the Premium Internal Employee Referral Pass.
   *
   * BUSINESS RULE:
   * Only users who have completed at least one verified, non-refunded paid interview credit purchase
   * are eligible. Free trial credits, normal Refer & Earn rewards, promotional giveaways,
   * and admin-granted credits STRICTLY DO NOT QUALIFY.
   *
   * Once qualified via a valid paid purchase, the user remains eligible even after consuming that credit.
   */
  public static async checkReferralPassEligibility(
    userId: string,
    jobIdOrSlug?: string
  ): Promise<ReferralPassEligibilityResult> {
    if (!userId) {
      return {
        isEligible: false,
        reason: "USER_NOT_FOUND",
        userMessage: "Authentication required to check referral pass eligibility.",
      };
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      return {
        isEligible: false,
        reason: "USER_NOT_FOUND",
        userMessage: "User account could not be found.",
      };
    }

    // 0. Check Founder's Launch Offer campaign eligibility
    const offerCheck = await LaunchOfferService.isOfferActiveForJob(jobIdOrSlug);
    if (offerCheck.isActive) {
      return {
        isEligible: true,
        reason: "LAUNCH_OFFER_ACTIVE",
        campaignName: offerCheck.config.campaignName,
        badgeText: offerCheck.config.badgeText,
        userMessage: "Special launch benefit: Access this eligible referral opportunity without paying a referral access fee.",
      };
    }

    // 1. Check for genuine, non-refunded, paid Razorpay orders
    const qualifyingOrder = await db.paymentOrder.findFirst({
      where: {
        userId,
        status: "PAID",
        amount: { gt: 0 },
        razorpayPaymentId: { not: null },
      },
      orderBy: { paidAt: "desc" },
    });

    if (qualifyingOrder) {
      return {
        isEligible: true,
        reason: "PURCHASE_VERIFIED",
        qualifyingOrderId: qualifyingOrder.id,
        qualifyingPaidAt: qualifyingOrder.paidAt || qualifyingOrder.createdAt,
        qualifyingAmount: qualifyingOrder.amount,
        qualifyingProductId: qualifyingOrder.productId,
        userMessage: "Verified paid purchase found. You are eligible for the Internal Employee Referral Pass.",
      };
    }

    // 2. Check if user only had refunded orders
    const refundedOrder = await db.paymentOrder.findFirst({
      where: {
        userId,
        status: "REFUNDED",
      },
    });

    if (refundedOrder) {
      return {
        isEligible: false,
        reason: "REFUNDED_PURCHASE",
        userMessage: "Your previous purchase was refunded. A verified active purchase is required for referral pass access.",
      };
    }

    // 3. User has no qualifying paid purchase (only free/referral/promo credits)
    return {
      isEligible: false,
      reason: "NO_PAID_PURCHASE",
      userMessage: "Purchase an AI interview credit to become eligible for selected internal employee referral opportunities. Free credits from Refer & Earn or promo rewards do not qualify.",
    };
  }

  /**
   * Retrieves the comprehensive status of the referral pass for a specific user and job.
   */
  public static async getPassStatus(userId?: string | null, jobSlugOrId?: string) {
    if (!userId) {
      return {
        isAuthenticated: false,
        isEligible: false,
        reason: "UNAUTHENTICATED",
        userMessage: "Sign in to check your eligibility for the Internal Employee Referral Pass.",
        existingRequest: null,
      };
    }

    const eligibility = await this.checkReferralPassEligibility(userId, jobSlugOrId);

    let existingRequest = null;
    if (jobSlugOrId) {
      existingRequest = await db.referralPassRequest.findFirst({
        where: {
          userId,
          OR: [
            { jobId: jobSlugOrId },
            { job: { slug: jobSlugOrId } },
          ],
        },
        orderBy: { createdAt: "desc" },
      });
    }

    return {
      isAuthenticated: true,
      isEligible: eligibility.isEligible,
      reason: eligibility.reason,
      qualifyingOrderId: eligibility.qualifyingOrderId,
      userMessage: eligibility.userMessage,
      campaignName: eligibility.campaignName,
      badgeText: eligibility.badgeText,
      existingRequest,
    };
  }

  /**
   * Submits a new Internal Employee Referral Pass Request.
   * Strictly enforces backend purchase eligibility before allowing creation.
   */
  public static async submitPassRequest(params: SubmitReferralPassParams) {
    const { userId, jobId, fullName, email, experienceLevel, resumeUrl, portfolioUrl, skills, additionalNotes } = params;

    // 1. Verify eligibility
    const eligibility = await this.checkReferralPassEligibility(userId, jobId);
    if (!eligibility.isEligible) {
      const error: any = new Error(
        "Ineligible: A verified paid AI interview credit purchase or active launch offer is required to request an Internal Employee Referral Pass."
      );
      error.statusCode = 403;
      error.reason = eligibility.reason;
      throw error;
    }

    // 2. Fetch Job Details if jobId provided
    let companyName = params.companyName || "Partner Employer";
    let targetRole = params.targetRole || "Engineering Role";
    let verifiedJobId: string | null = null;

    if (jobId) {
      const job = await db.job.findFirst({
        where: {
          OR: [{ id: jobId }, { slug: jobId }],
        },
        include: { company: true },
      });

      if (job) {
        verifiedJobId = job.id;
        companyName = job.company?.name || companyName;
        targetRole = job.title || targetRole;

        // 3. Prevent duplicate pending requests for the same job
        const existingPending = await db.referralPassRequest.findFirst({
          where: {
            userId,
            jobId: job.id,
            status: "PENDING",
          },
        });

        if (existingPending) {
          const err: any = new Error("You already have an active referral pass request under review for this opening.");
          err.statusCode = 409;
          throw err;
        }
      }
    }

    // 4. Validate Required Fields
    if (!fullName?.trim() || !email?.trim() || !resumeUrl?.trim()) {
      const err: any = new Error("Full name, email, and resume URL are required to request a referral pass.");
      err.statusCode = 400;
      throw err;
    }

    const isLaunchOffer = eligibility.reason === "LAUNCH_OFFER_ACTIVE";

    // 5. Create Request
    const request = await db.referralPassRequest.create({
      data: {
        userId,
        jobId: verifiedJobId,
        companyName,
        targetRole,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        experienceLevel: experienceLevel || "Fresher",
        resumeUrl: resumeUrl.trim(),
        portfolioUrl: portfolioUrl?.trim() || null,
        skills: JSON.stringify(skills || []),
        additionalNotes: additionalNotes?.trim() || null,
        status: "PENDING",
        qualifyingOrderId: isLaunchOffer ? "FOUNDER_LAUNCH_OFFER" : (eligibility.qualifyingOrderId || null),
        grantedViaOffer: isLaunchOffer,
        campaignName: isLaunchOffer ? (eligibility.campaignName || "VEYRAI FOUNDER'S LAUNCH OFFER") : null,
      },
    });

    if (isLaunchOffer) {
      await LaunchOfferService.recordOfferClaim();
    }

    return request;
  }

  /**
   * Founder-only: Retrieves referral pass requests with filters and high-level conversion stats.
   */
  public static async getAdminRequests(params: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (params.status && params.status !== "ALL") {
      where.status = params.status;
    }
    if (params.search?.trim()) {
      const term = params.search.trim();
      where.OR = [
        { fullName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { companyName: { contains: term, mode: "insensitive" } },
        { targetRole: { contains: term, mode: "insensitive" } },
      ];
    }

    const [requests, total, totalPending, totalApproved, totalRejected, totalMoreInfo] = await Promise.all([
      db.referralPassRequest.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true,
              createdAt: true,
            },
          },
          job: {
            select: {
              id: true,
              title: true,
              slug: true,
              location: true,
              referralNote: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      db.referralPassRequest.count({ where }),
      db.referralPassRequest.count({ where: { status: "PENDING" } }),
      db.referralPassRequest.count({ where: { status: "APPROVED" } }),
      db.referralPassRequest.count({ where: { status: "REJECTED" } }),
      db.referralPassRequest.count({ where: { status: "MORE_INFO_REQUIRED" } }),
    ]);

    // Count distinct users who have paid for credits vs total requests
    const eligiblePaidUsersCount = await db.paymentOrder.groupBy({
      by: ["userId"],
      where: { status: "PAID", amount: { gt: 0 } },
    });

    return {
      requests,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
      counts: {
        total,
        pending: totalPending,
        approved: totalApproved,
        rejected: totalRejected,
        moreInfoRequired: totalMoreInfo,
        eligiblePaidUsers: eligiblePaidUsersCount.length,
      },
    };
  }

  /**
   * Founder-only: Review, Approve, Reject, or Request More Info on a candidate request.
   */
  public static async updateRequestStatus(params: {
    requestId: string;
    status: "PENDING" | "APPROVED" | "REJECTED" | "MORE_INFO_REQUIRED";
    adminNotes?: string;
    founderEmail: string;
    founderUserId: string;
  }) {
    const { requestId, status, adminNotes, founderEmail, founderUserId } = params;

    const existing = await db.referralPassRequest.findUnique({
      where: { id: requestId },
      include: { user: true, job: true },
    });

    if (!existing) {
      const err: any = new Error("Referral pass request not found.");
      err.statusCode = 404;
      throw err;
    }

    const updated = await db.referralPassRequest.update({
      where: { id: requestId },
      data: {
        status,
        adminNotes: adminNotes !== undefined ? adminNotes : existing.adminNotes,
        reviewedAt: new Date(),
        reviewedByEmail: founderEmail,
      },
    });

    // Record auditable administrative action
    await db.adminAuditLog.create({
      data: {
        adminUserId: founderUserId,
        adminEmail: founderEmail,
        action: `REFERRAL_PASS_${status}`,
        targetType: "SYSTEM",
        targetId: requestId,
        metadata: JSON.stringify({
          candidateEmail: existing.email,
          companyName: existing.companyName,
          targetRole: existing.targetRole,
          previousStatus: existing.status,
          newStatus: status,
          adminNotes,
        }),
      },
    }).catch(() => {});

    return updated;
  }
}
