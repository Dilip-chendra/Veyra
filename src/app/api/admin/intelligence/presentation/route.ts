import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import {
  applyPresentationSimulationEvent,
  createInitialPresentationScenario,
  normalizePresentationScenario,
  type PresentationScenarioState,
  type PresentationSimulationEvent,
} from "@/lib/analytics/presentationScenario";

export const runtime = "nodejs";

async function readOrSeedScenario(): Promise<PresentationScenarioState> {
  const rows = (await db
    .$queryRawUnsafe(`SELECT "stateJson" FROM "FounderPresentationScenario" WHERE "id" = 'DEFAULT_SCENARIO' LIMIT 1`)
    .catch(() => [])) as Array<{ stateJson: string }>;

  if (rows[0]?.stateJson) {
    try {
      return normalizePresentationScenario(JSON.parse(rows[0].stateJson));
    } catch {}
  }

  const initial = createInitialPresentationScenario();
  await db
    .$executeRawUnsafe(
      `INSERT INTO "FounderPresentationScenario" ("id", "stateJson", "updatedAt")
       VALUES ('DEFAULT_SCENARIO', $1, NOW())
       ON CONFLICT ("id") DO NOTHING`,
      JSON.stringify(initial)
    )
    .catch(() => {});
  return initial;
}

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const scenario = await readOrSeedScenario();
    return NextResponse.json({ success: true, isolated: true, scenario });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load presentation scenario" },
      { status: err?.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const body = (await req.json().catch(() => ({}))) as {
      event?: PresentationSimulationEvent;
      eventId?: string;
      interviewMode?: string;
    };

    const validEvents: PresentationSimulationEvent[] = [
      "NEW_REGISTRATION",
      "NEW_INTERVIEW",
      "ACCOUNT_VERIFICATION",
      "FIRST_QUALIFYING_INTERVIEW",
      "INTERVIEW_COMPLETION",
      "USER_ACTIVITY",
      "EMPLOYER_REGISTRATION",
      "ORGANIZATION_ACTIVATION",
      "FOUNDING_ACCESS_ACTIVATION",
      "RESET",
    ];
    if (!body.event || !validEvents.includes(body.event)) {
      return NextResponse.json({ error: "Invalid presentation simulation event" }, { status: 400 });
    }

    const current = await readOrSeedScenario();
    const { state: updated, deduplicated } = applyPresentationSimulationEvent(current, body.event, {
      eventId: body.eventId,
      interviewMode: body.interviewMode,
    });

    if (!deduplicated) {
      await db.$executeRawUnsafe(
        `INSERT INTO "FounderPresentationScenario" ("id", "stateJson", "updatedByUserId", "updatedAt")
         VALUES ('DEFAULT_SCENARIO', $1, $2, NOW())
         ON CONFLICT ("id") DO UPDATE
         SET "stateJson" = EXCLUDED."stateJson", "updatedByUserId" = EXCLUDED."updatedByUserId", "updatedAt" = NOW()`,
        JSON.stringify(updated),
        founder.userId
      );
    }

    return NextResponse.json({ success: true, isolated: true, deduplicated, scenario: updated });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update presentation scenario" },
      { status: err?.statusCode || 500 }
    );
  }
}
