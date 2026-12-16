import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const revalidate = 60; // 60s ISR + CDN cache

export async function GET() {
  try {
    const [userCount, interviewTotalCount, completedCount, jobCount] = await Promise.all([
      db.user.count(),
      db.interview.count(),
      db.interview.count({ where: { status: "COMPLETED" } }),
      db.job.count({ where: { status: "PUBLISHED" } }),
    ]);

    return NextResponse.json(
      {
        success: true,
        users: userCount,
        interviewsTotal: interviewTotalCount,
        interviewsCompleted: completedCount,
        publishedJobs: jobCount,
        measurementDefinition: "Direct verified database row counts (unpadded)",
        period: "all_time",
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      }
    );
  } catch (error) {
    console.error("[public-metrics] Failed to query database metrics:", error);
    return NextResponse.json(
      {
        success: false,
        users: null,
        interviewsTotal: null,
        interviewsCompleted: null,
        publishedJobs: 0,
      },
      { status: 500 }
    );
  }
}
