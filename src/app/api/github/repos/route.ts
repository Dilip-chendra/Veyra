import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { GitHubApiError, GitHubService } from "@/lib/services/githubService";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const input = (searchParams.get("input") || searchParams.get("username") || "").trim();
  if (!input) {
    return NextResponse.json(
      { error: "Provide a GitHub username or profile URL.", code: "MISSING_GITHUB_INPUT" },
      { status: 400 }
    );
  }

  try {
    const token = (req.headers.get("x-github-token") || "").trim() || undefined;
    const result = await GitHubService.listUserPublicRepositories(input, token);
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    if (err instanceof GitHubApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: err?.message || "Failed to retrieve GitHub repositories.", code: "GITHUB_UPSTREAM_ERROR" },
      { status: 502 }
    );
  }
}
