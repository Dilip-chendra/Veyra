import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "ALL";

    const where: any = {};
    if (status !== "ALL") {
      where.status = status;
    }

    const reports = await db.jobReport.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        job: {
          select: {
            id: true,
            title: true,
            slug: true,
            status: true,
            applicationUrl: true,
            company: { select: { name: true, logoUrl: true } },
          },
        },
      },
    });

    return NextResponse.json({ reports });
  } catch (error: any) {
    const statusCode = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to load job reports" }, { status: statusCode });
  }
}
