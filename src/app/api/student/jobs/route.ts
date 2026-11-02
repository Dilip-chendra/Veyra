import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session || !session.userId) {
      return NextResponse.json({ error: "Unauthorized: Sign in required" }, { status: 401 });
    }

    const portfolio = await JobService.getStudentPortfolio(session.userId);
    return NextResponse.json(portfolio);
  } catch (error: any) {
    console.error("[API Student Jobs Error]:", error);
    return NextResponse.json({ error: error.message || "Failed to load student career data" }, { status: 500 });
  }
}
