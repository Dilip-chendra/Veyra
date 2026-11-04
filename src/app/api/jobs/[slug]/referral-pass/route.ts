import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { ReferralPassService } from "@/lib/services/referralPassService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await props.params;
    const session = await getSessionFromRequest(req);

    const job = await db.job.findFirst({
      where: {
        OR: [{ slug }, { id: slug }],
      },
      select: {
        id: true,
        title: true,
        slug: true,
        hasReferral: true,
        referralNote: true,
        company: {
          select: { name: true, slug: true },
        },
      },
    });

    if (!job) {
      return NextResponse.json({ error: "Job opportunity not found." }, { status: 404 });
    }

    if (!job.hasReferral) {
      return NextResponse.json({
        hasReferral: false,
        message: "This opportunity does not currently have an internal referral pass.",
      });
    }

    const launchOffer = await ReferralPassService.checkReferralPassEligibility("GUEST_PREVIEW", job.id).catch(() => null);

    if (!session?.userId) {
      return NextResponse.json({
        isAuthenticated: false,
        isEligible: false,
        isLaunchOffer: launchOffer?.reason === "LAUNCH_OFFER_ACTIVE",
        badgeText: launchOffer?.badgeText || "100% FREE — LAUNCH OFFER",
        campaignName: launchOffer?.campaignName || "VEYRAI FOUNDER'S LAUNCH OFFER",
        reason: "UNAUTHENTICATED",
        userMessage: "Sign in to Veyrai to access this eligible referral opportunity without paying referral access fees.",
        existingRequest: null,
        referralNote: null, // Protect confidential referral details from unauthenticated visitors
      });
    }

    const status = await ReferralPassService.getPassStatus(session.userId, job.id);

    return NextResponse.json({
      hasReferral: true,
      ...status,
      isLaunchOffer: status.reason === "LAUNCH_OFFER_ACTIVE",
      // Disclose confidential employee referral notes if the candidate is eligible (via launch offer or verified purchase)
      referralNote: status.isEligible ? job.referralNote : null,
      companyName: job.company?.name,
      jobTitle: job.title,
    });
  } catch (error: any) {
    console.error("[API Job Referral Pass GET Error]:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to retrieve referral pass status." },
      { status: error?.statusCode || 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  props: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await props.params;
    const session = await getSessionFromRequest(req);

    if (!session?.userId) {
      return NextResponse.json(
        { error: "Authentication required to request an Internal Employee Referral Pass." },
        { status: 401 }
      );
    }

    const job = await db.job.findFirst({
      where: {
        OR: [{ slug }, { id: slug }],
      },
      include: { company: true },
    });

    if (!job) {
      return NextResponse.json({ error: "Job opportunity not found." }, { status: 404 });
    }

    if (!job.hasReferral) {
      return NextResponse.json(
        { error: "This role does not currently have an active internal employee referral program." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));

    // Server-side submission with strict purchase-gated access check
    const request = await ReferralPassService.submitPassRequest({
      userId: session.userId,
      jobId: job.id,
      companyName: job.company?.name || "Partner Employer",
      targetRole: job.title,
      fullName: body.fullName || session.name || "",
      email: body.email || session.email || "",
      experienceLevel: body.experienceLevel || job.experienceLevel,
      resumeUrl: body.resumeUrl,
      portfolioUrl: body.portfolioUrl,
      skills: body.skills,
      additionalNotes: body.additionalNotes,
    });

    return NextResponse.json({
      success: true,
      message: "Your referral pass request has been submitted successfully and is now under review by our engineering network.",
      request,
    });
  } catch (error: any) {
    console.error("[API Job Referral Pass POST Error]:", error);
    return NextResponse.json(
      {
        error: error?.message || "Failed to submit referral pass request.",
        reason: error?.reason,
      },
      { status: error?.statusCode || 400 }
    );
  }
}
