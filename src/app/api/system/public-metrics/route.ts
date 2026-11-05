import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 60; // 60s cache

export async function GET() {
  try {
    const [userCount, interviewCount, jobCount] = await Promise.all([
      db.user.count(),
      db.interview.count({ where: { status: "COMPLETED" } }),
      db.job.count({ where: { status: "PUBLISHED" } }),
    ]);

    // Marketing baseline constraints: never return less than marketing baseline
    const displayUsers = Math.max(1000, userCount);
    const displayInterviews = Math.max(800, interviewCount);

    return NextResponse.json(
      {
        success: true,
        users: displayUsers,
        interviewsCompleted: displayInterviews,
        publishedJobs: jobCount,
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
        users: 1000,
        interviewsCompleted: 800,
        publishedJobs: 0,
      },
      { status: 500 }
    );
  }
}
