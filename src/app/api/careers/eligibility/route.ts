import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { db } from "../../../../lib/db.ts";
import { CAREER_CONFIG } from "../../../../lib/config/careerConfig.ts";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req);

    if (!session) {
      return Response.json({
        isAuthenticated: false,
        user: null,
        interviewCount: 0,
        completedInterviews: [],
        isEligible: false,
        requiredCount: CAREER_CONFIG.minimumRequiredInterviews,
      });
    }

    // Query user's actual completed interviews from PostgreSQL
    const completedInterviews = await db.interview.findMany({
      where: {
        userId: session.userId,
        status: "COMPLETED",
      },
      select: {
        id: true,
        title: true,
        role: true,
        interviewType: true,
        completedAt: true,
        createdAt: true,
      },
      orderBy: { completedAt: "desc" },
    });

    const count = completedInterviews.length;
    const isEligible = count >= CAREER_CONFIG.minimumRequiredInterviews;

    return Response.json({
      isAuthenticated: true,
      user: {
        name: session.name,
        email: session.email,
      },
      interviewCount: count,
      completedInterviews: completedInterviews.map((i) => ({
        id: i.id,
        title: i.title,
        role: i.role,
        interviewType: i.interviewType,
        completedAt: i.completedAt ? i.completedAt.toISOString() : null,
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
