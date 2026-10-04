import { NextRequest, NextResponse } from "next/server";
import { CodeExecutionService } from "@/lib/services/codeExecutionService";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const language = body.language || "python";
    const code = body.code || body.sourceCode || "";
    const stdin = body.stdin || "";
    const testCases = body.testCases || [];

    if (!code || !code.trim()) {
      return NextResponse.json({ error: "Source code cannot be empty" }, { status: 400 });
    }

    const executionResult = await CodeExecutionService.executeCode(language, code, stdin, testCases);
    const complexityAnalysis = CodeExecutionService.analyzeComplexity(code);

    return NextResponse.json({
      ...executionResult,
      complexityAnalysis,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to execute code" }, { status: 500 });
  }
}
