import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import { db } from "@/lib/db";
import type { ReviewerAuditAction, IntegrityRiskTier } from "@/types";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Employers, Co-Founders, and Admins are permitted to adjudicate assessments
  if (session.role !== "EMPLOYER" && session.role !== "ADMIN" && session.role !== "COFOUNDER") {
    return NextResponse.json(
      { error: "Forbidden: Only employers or authorized reviewers may adjudicate assessment integrity" },
      { status: 403 }
    );
  }

  const { id: interviewId } = await params;

  try {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: {
        id: true,
        userId: true,
        orgId: true,
        blueprint: true,
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Assessment session not found" }, { status: 404 });
    }

    // Strict Tenant Isolation & Active Membership Check
    if (!(await AuthorizationService.canAccessInterviewStrict(session, interview as any))) {
      return NextResponse.json(
        { error: "Forbidden: You cannot review candidate assessments outside your organization" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = body.action as ReviewerAuditAction["action"];
    const notes = String(body.notes || "").trim();

    if (!action || !["MARK_REVIEWED", "DISMISS_FALSE_POSITIVE", "REQUEST_FOLLOW_UP", "CONFIRM_BREACH"].includes(action)) {
      return NextResponse.json({ error: "Invalid reviewer action specified" }, { status: 400 });
    }

    if ((action === "DISMISS_FALSE_POSITIVE" || action === "CONFIRM_BREACH") && !notes) {
      return NextResponse.json(
        { error: "Reviewer rationale notes are required when dismissing false positives or confirming violations." },
        { status: 400 }
      );
    }

    const reviewerAction: ReviewerAuditAction = {
      reviewerId: session.userId,
      reviewerEmail: session.email || "reviewer@organization",
      action,
      notes: notes || `Action marked as ${action.replace(/_/g, " ")} by reviewer`,
      timestamp: Date.now(),
    };

    // Parse and update blueprint
    let blueprintObj: any = {};
    try {
      if (interview.blueprint) blueprintObj = JSON.parse(interview.blueprint);
    } catch {}

    const integritySummary = blueprintObj.integritySummary || {
      fullscreenExits: 0,
      tabSwitches: 0,
      blurEvents: 0,
      pastesRecorded: 0,
      cameraAnomalies: 0,
      adherenceScore: 100,
      events: [],
      overallFlag: "NORMAL",
    };

    if (!integritySummary.reviewerActions) {
      integritySummary.reviewerActions = [];
    }
    integritySummary.reviewerActions.push(reviewerAction);

    // If dismissing false positives or marking reviewed clean, adjust flag
    if (action === "DISMISS_FALSE_POSITIVE" || action === "MARK_REVIEWED") {
      integritySummary.overallFlag = "NORMAL";
      integritySummary.riskTier = "LOW" as IntegrityRiskTier;
    } else if (action === "CONFIRM_BREACH") {
      integritySummary.overallFlag = "MANUAL_REVIEW_RECOMMENDED";
      integritySummary.riskTier = "CRITICAL" as IntegrityRiskTier;
    }

    blueprintObj.integritySummary = integritySummary;

    // Update interview record
    await db.interview.update({
      where: { id: interviewId },
      data: {
        blueprint: JSON.stringify(blueprintObj),
      },
    });

    // Record immutable audit event
    await db.auditEvent.create({
      data: {
        userId: session.userId,
        action: `ASSESSMENT_ADJUDICATED_${action}`,
        details: JSON.stringify({
          interviewId,
          reviewerAction,
        }),
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      reviewerAction,
      integritySummary,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to save reviewer adjudication" }, { status: 500 });
  }
}
