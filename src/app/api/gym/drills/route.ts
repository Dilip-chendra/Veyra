import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    let drills = await db.microDrill.findMany({
      where: { userId: session.userId },
      include: {
        attempts: {
          orderBy: { createdAt: "desc" },
          take: 3,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // If candidate has no drills yet, seed initial foundational drills based on their profile
    if (drills.length === 0) {
      const profile = await db.candidateProfile.findUnique({
        where: { userId: session.userId },
      });
      const role = profile?.targetRole || "Full Stack Engineer";

      const defaultDrills = [
        {
          userId: session.userId,
          title: "System Design: Distributed Cache Invalidation",
          drillType: "SYSTEM_DESIGN",
          prompt: `You have a high-throughput API gateway backed by Redis and PostgreSQL. When a master record is mutated, how do you prevent stale cache reads while guarding against a thundering herd (cache stampede) across 50,000 req/sec?`,
          idealCriteria: JSON.stringify([
            "Explicit invalidation pattern: Cache-aside vs Write-through vs CDC (Debezium)",
            "Stampede mitigation: Mutex locking, probabilistic early expiration (XFetch), or background refresh",
            "Latency benchmarks: Sub-5ms cache lookup vs DB p99 protection",
          ]),
          timeLimitSeconds: 180,
        },
        {
          userId: session.userId,
          title: "STAR Behavioral: Production Incident & Ownership",
          drillType: "BEHAVIORAL_STAR",
          prompt: `Describe a critical production bug or outage that was caused by code or architecture you owned. How did you diagnose it under pressure, and what structural safeguards did you put in place to ensure it could never happen again?`,
          idealCriteria: JSON.stringify([
            "Situation & Task clearly defined with operational severity",
            "Direct personal accountability (avoiding 'we did' for personal mistakes)",
            "Systemic post-mortem safeguards: Automated regression tests, circuit breakers, or canary stages",
          ]),
          timeLimitSeconds: 180,
        },
        {
          userId: session.userId,
          title: "Architectural Trade-Off: ACID vs Eventual Consistency",
          drillType: "PROJECT_DEFENSE",
          prompt: `Under what specific throughput, partition, or geographic distribution constraints would you deliberately abandon ACID transactions in favor of eventual consistency with saga orchestration? Walk through the failure recovery mechanics.`,
          idealCriteria: JSON.stringify([
            "CAP theorem trade-offs under network partition",
            "Saga pattern: Compensating transactions vs 2PC distributed locks",
            "Data reconciliation: Dead-letter queues, idempotent consumer retries",
          ]),
          timeLimitSeconds: 180,
        },
      ];

      for (const d of defaultDrills) {
        await db.microDrill.create({ data: d });
      }

      drills = await db.microDrill.findMany({
        where: { userId: session.userId },
        include: {
          attempts: {
            orderBy: { createdAt: "desc" },
            take: 3,
          },
        },
        orderBy: { createdAt: "desc" },
      });
    }

    return NextResponse.json({
      success: true,
      drills,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to load gym drills" }, { status: 500 });
  }
}
