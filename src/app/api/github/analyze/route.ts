import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { GitHubApiError, GitHubService } from "@/lib/services/githubService";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    await RateLimitService.assertRateLimit(
      `github_an:${session.userId}`,
      20,
      600,
      "Too many repository analysis requests. Please wait a few minutes."
    );

    const body = await req.json();
    const { repoUrl, repoUrls, token } = body || {};
    const singleInput = typeof repoUrl === "string" ? repoUrl.trim() : "";
    const listInput: string[] = Array.isArray(repoUrls)
      ? repoUrls.map((u: any) => String(u || "").trim()).filter(Boolean).slice(0, 4)
      : [];

    if (!singleInput && listInput.length === 0) {
      return NextResponse.json({ error: "Repository URL or username is required", code: "INVALID_GITHUB_INPUT" }, { status: 400 });
    }

    if (singleInput && listInput.length === 0) {
      const parsedSingle = GitHubService.parseGitHubInput(singleInput);
      if (!parsedSingle) {
        return NextResponse.json(
          { error: `Invalid GitHub reference "${singleInput}".`, code: "INVALID_GITHUB_INPUT" },
          { status: 400 }
        );
      }
      if (parsedSingle.kind === "user") {
        const listing = await GitHubService.listUserPublicRepositories(parsedSingle.owner, token);
        return NextResponse.json({
          success: true,
          kind: "USER_PROFILE_LISTING",
          ...listing,
        });
      }
    }

    const targets = listInput.length > 0 ? listInput : [singleInput];
    const analyses: Array<{ projectId: string; analysis: any; repoUrl: string }> = [];

    for (const targetUrl of targets) {
      const analysis = await GitHubService.analyzeRepository(targetUrl, token, undefined, {
        skipAiQuestions: targets.length > 1,
      });

      const projName = `${analysis.owner}/${analysis.repoName}`;
      const existing = await db.project.findFirst({
        where: { userId: session.userId, name: projName },
        orderBy: { createdAt: "desc" },
      });

      const project = existing
        ? await db.project.update({
            where: { id: existing.id },
            data: {
              description: analysis.description,
              repoUrl: `https://github.com/${analysis.owner}/${analysis.repoName}`,
              architectureSummary: analysis.architectureSummary,
              techStack: JSON.stringify(analysis.detectedFrameworks),
              claims: JSON.stringify(analysis.defenseQuestions),
            },
          })
        : await db.project.create({
            data: {
              userId: session.userId,
              name: projName,
              description: analysis.description,
              repoUrl: `https://github.com/${analysis.owner}/${analysis.repoName}`,
              architectureSummary: analysis.architectureSummary,
              techStack: JSON.stringify(analysis.detectedFrameworks),
              claims: JSON.stringify(analysis.defenseQuestions),
            },
          });

      await db.repository.create({
        data: {
          userId: session.userId,
          projectId: project.id,
          owner: analysis.owner,
          repoName: analysis.repoName,
          languages: JSON.stringify(analysis.languages),
          structureSummary: `${analysis.tree.length} architectural files indexed`,
          readmeContent: analysis.readme,
          dependencySummary: JSON.stringify(analysis.dependencySummary),
        },
      });

      for (const defenseQ of analysis.defenseQuestions.slice(0, 2)) {
        await db.candidateClaim.create({
          data: {
            userId: session.userId,
            claimText: `Author of ${analysis.repoName} (${analysis.primaryLanguage}) implementing ${analysis.detectedFrameworks.join(", ") || "custom architecture"}`,
            domain: "PROJECT_ARCHITECTURE",
            source: "GITHUB",
            status: "UNTESTED",
            evidenceNotes: String(defenseQ).slice(0, 240),
          },
        });
      }

      analyses.push({
        projectId: project.id,
        analysis,
        repoUrl: `https://github.com/${analysis.owner}/${analysis.repoName}`,
      });
    }

    return NextResponse.json({
      success: true,
      kind: analyses.length > 1 ? "MULTI_REPO_ANALYSIS" : "SINGLE_REPO_ANALYSIS",
      projectId: analyses[0].projectId,
      analysis: analyses[0].analysis,
      analyses,
    });
  } catch (err: any) {
    if (err instanceof GitHubApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds, cachedAnalysis: err.cachedAnalysis },
        { status: err.status }
      );
    }
    return NextResponse.json({ error: err?.message || "Failed to analyze GitHub repository" }, { status: 502 });
  }
}
