import { getSessionFromRequest, createSessionToken, setSessionCookie } from "../../../../lib/auth.ts";
import { OrganizationService } from "../../../../lib/services/organizationService.ts";
import { db } from "../../../../lib/db.ts";
import { recordLiveAnalyticsEventPrisma } from "../../../../lib/analytics/liveAnalyticsLedger.ts";

export async function POST(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  const role = (session.role || "").toUpperCase();
  if (role !== "ADMIN" && role !== "COFOUNDER" && role !== "EMPLOYER") {
    return Response.json(
      { error: "Forbidden: Organisation workspace setup requires approval. Please submit an organisation request first." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";

    if (!name) {
      return Response.json({ error: "Organization name is required." }, { status: 400 });
    }

    const result = await OrganizationService.createOrganization(session.userId, { name });

    await recordLiveAnalyticsEventPrisma(db as any, {
      eventType: "ORGANIZATION_ACTIVATION",
      entityId: result.organization.id,
      userId: session.userId,
    }).catch(() => {});
    await recordLiveAnalyticsEventPrisma(db as any, {
      eventType: "EMPLOYER_REGISTRATION",
      entityId: session.userId,
      userId: session.userId,
    }).catch(() => {});

    // Refresh JWT session cookie with the new orgId
    const updatedToken = await createSessionToken({
      userId: session.userId,
      email: session.email,
      name: session.name,
      role: "EMPLOYER",
      orgId: result.organization.id,
    });

    const cookieOptions = setSessionCookie(updatedToken);
    const headers = new Headers();
    headers.append(
      "Set-Cookie",
      `${cookieOptions.name}=${cookieOptions.value}; Path=${cookieOptions.path}; Max-Age=${cookieOptions.maxAge}; ${cookieOptions.httpOnly ? "HttpOnly;" : ""} SameSite=${cookieOptions.sameSite}`
    );

    return new Response(
      JSON.stringify({
        success: true,
        message: "Organization created successfully.",
        organization: result.organization,
      }),
      {
        status: 200,
        headers,
      }
    );
  } catch (err: any) {
    console.error("[Organization Setup Error]:", err);
    return Response.json(
      { error: err.message || "Failed to create organization." },
      { status: 500 }
    );
  }
}
