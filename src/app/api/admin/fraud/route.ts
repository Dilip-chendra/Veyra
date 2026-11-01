import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { RiskService } from "@/lib/services/riskService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isFounderOrAdmin =
    session.role === "ADMIN" ||
    (session.email && session.email.toLowerCase() === "dilip.madagari@gmail.com");

  if (!isFounderOrAdmin) {
    return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  // 1. Fetch High Risk Profiles
  const highRiskProfiles = await db.identityRiskProfile.findMany({
    where: {
      OR: [{ riskLevel: "HIGH" }, { riskLevel: "CRITICAL" }, { riskScore: { gte: 50 } }],
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          phoneVerified: true,
          trustState: true,
          createdAt: true,
        },
      },
    },
    orderBy: { riskScore: "desc" },
    take: 50,
  });

  // 2. Fetch Identity Clusters with multi-accounts
  const clusters = await db.identityCluster.findMany({
    where: { totalAccounts: { gte: 2 } },
    include: {
      members: {
        include: {
          user: {
            select: { id: true, email: true, phone: true, trustState: true },
          },
        },
      },
    },
    orderBy: { totalAccounts: "desc" },
    take: 30,
  });

  // 3. Recent Abuse Events
  const recentAbuseEvents = await db.abuseEvent.findMany({
    orderBy: { timestamp: "desc" },
    take: 50,
  });

  // 4. Pending Appeals
  const pendingAppeals = await db.securityAppeal.findMany({
    where: { status: "PENDING" },
    include: {
      user: {
        select: { id: true, email: true, phone: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    highRiskProfiles,
    clusters,
    recentAbuseEvents,
    pendingAppeals,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isFounderOrAdmin =
    session.role === "ADMIN" ||
    (session.email && session.email.toLowerCase() === "dilip.madagari@gmail.com");

  if (!isFounderOrAdmin) {
    return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { action, targetUserId, appealId, adminNotes = "" } = body;

    if (action === "RESTRICT_USER" && targetUserId) {
      await db.user.update({
        where: { id: targetUserId },
        data: { trustState: "RESTRICTED" },
      });

      await db.auditEvent.create({
        data: {
          userId: targetUserId,
          action: "ADMIN_RESTRICTED_USER",
          details: JSON.stringify({ adminUserId: session.userId, adminNotes }),
        },
      });

      return NextResponse.json({ success: true, message: "User status updated to RESTRICTED." });
    }

    if (action === "UNRESTRICT_USER" && targetUserId) {
      await db.user.update({
        where: { id: targetUserId },
        data: { trustState: "PHONE_VERIFIED" },
      });

      await db.auditEvent.create({
        data: {
          userId: targetUserId,
          action: "ADMIN_UNRESTRICTED_USER",
          details: JSON.stringify({ adminUserId: session.userId, adminNotes }),
        },
      });

      return NextResponse.json({ success: true, message: "User status restored to PHONE_VERIFIED." });
    }

    if (action === "RESOLVE_APPEAL" && appealId) {
      const appealStatus = body.status === "APPROVED" ? "APPROVED" : "REJECTED";
      const appeal = await db.securityAppeal.update({
        where: { id: appealId },
        data: {
          status: appealStatus,
          reviewerId: session.userId,
          adminNotes,
          resolvedAt: new Date(),
        },
      });

      if (appealStatus === "APPROVED") {
        await db.user.update({
          where: { id: appeal.userId },
          data: { trustState: "PHONE_VERIFIED" },
        });
      }

      return NextResponse.json({ success: true, message: `Appeal ${appealStatus}.` });
    }

    return NextResponse.json({ error: "Invalid action or parameters." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Admin operation failed." }, { status: 500 });
  }
}
