import { getSessionFromRequest } from "../../../../../lib/auth.ts";
import { CompanyService } from "../../../../../lib/services/companyService.ts";
import { AuthorizationError } from "../../../../../lib/auth/authorization.ts";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  const { id: interviewId } = await params;

  try {
    const briefing = await CompanyService.executeHumanTakeover(interviewId, session);
    return Response.json({ success: true, briefing });
  } catch (err: any) {
    if (err instanceof AuthorizationError) {
      return Response.json({ error: err.message }, { status: err.statusCode });
    }
    return Response.json(
      { error: err.message || "Failed to execute human takeover" },
      { status: err.status || 500 }
    );
  }
}
