import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { db } from "../../../../lib/db.ts";
import { CAREER_CONFIG } from "../../../../lib/config/careerConfig.ts";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url, "http://localhost");
    const queryEmail = url.searchParams.get("email")?.trim().toLowerCase();
    const session = await getSessionFromRequest(req).catch(() => null);

    const candidateUserIds = new Set<string>();
    let candidateName = session?.name || "";
    let candidateEmail = session?.email || queryEmail || "";

    if (session?.userId) {
      candidateUserIds.add(session.userId);
    }

    if (queryEmail) {
      try {
        const matchingUser = await db.user.findFirst({
          where: {
            email: { equals: queryEmail, mode: "insensitive" },
          },
          select: { id: true, name: true, email: true },
        });

        if (matchingUser) {
          candidateUserIds.add(matchingUser.id);
          if (!candidateName && matchingUser.name) candidateName = matchingUser.name;
          if (!candidateEmail) candidateEmail = matchingUser.email;
        }
      } catch (err: any) {
        console.warn("[CareerEligibilityAPI] User email lookup warning:", err.message);
      }
    }

    if (candidateUserIds.size === 0) {
      return Response.json({
        isAuthenticated: Boolean(session),
        hasProfile: false,
        user: session?.userId ? { name: session.name, email: session.email } : null,
        interviewCount: 0,
        completedInterviews: [],
        isEligible: false,
        requiredCount: CAREER_CONFIG.minimumRequiredInterviews,
      });
    }

    const userIdsArray = Array.from(candidateUserIds);

    // Query user's completed interviews or actively conducted sessions with recorded turns/answers
    const candidateInterviews = await db.interview.findMany({
      where: {
        userId: { in: userIdsArray },
        OR: [
          { status: "COMPLETED" },
          {
            status: { in: ["WAITING_FOR_INPUT", "IN_PROGRESS"] },
            turns: { some: {} },
          },
          {
            status: { in: ["WAITING_FOR_INPUT", "IN_PROGRESS"] },
            answers: { some: {} },
          },
        ],
      },
      select: {
        id: true,
        title: true,
        role: true,
        interviewType: true,
        status: true,
        completedAt: true,
        createdAt: true,
        _count: { select: { turns: true, answers: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    // Auto-finalize any conducted interviews that were left open so they transition cleanly
    for (const iv of candidateInterviews) {
      if (iv.status !== "COMPLETED" && (iv._count.turns > 0 || iv._count.answers > 0)) {
        try {
          await db.interview.update({
            where: { id: iv.id },
            data: {
              status: "COMPLETED",
              completedAt: iv.completedAt || new Date(),
            },
          });
          iv.status = "COMPLETED";
        } catch (e: any) {
          console.warn("[CareerEligibilityAPI] Non-fatal auto-finalize notice:", e.message);
        }
      }
    }

    const count = candidateInterviews.length;
    const isEligible = count >= CAREER_CONFIG.minimumRequiredInterviews;

    return Response.json({
      isAuthenticated: Boolean(session),
      hasProfile: true,
      user: {
        name: candidateName,
        email: candidateEmail,
      },
      interviewCount: count,
      completedInterviews: candidateInterviews.map((i) => ({
        id: i.id,
        title: i.title,
        role: i.role,
        interviewType: i.interviewType,
        completedAt: i.completedAt ? i.completedAt.toISOString() : i.createdAt.toISOString(),
        createdAt: i.createdAt.toISOString(),
      })),
      isEligible,
      requiredCount: CAREER_CONFIG.minimumRequiredInterviews,
    });
  } catch (err: any) {
    console.error("[CareerEligibilityAPI] Error checking eligibility:", err);
    return Response.json(
      {
        isAuthenticated: false,
        hasProfile: false,
        user: null,
        interviewCount: 0,
        completedInterviews: [],
        isEligible: false,
        requiredCount: CAREER_CONFIG.minimumRequiredInterviews,
      },
      { status: 500 }
    );
  }
}
