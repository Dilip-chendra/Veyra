import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { EnvConfig } from "@/lib/config/env";
import { db } from "@/lib/db";
import { CartesiaManagedAgentProvider } from "@/lib/providers/cartesiaManagedAgentProvider";
import { CartesiaUsageMonitor } from "@/lib/services/cartesiaUsageMonitor";

export const runtime = "nodejs";

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * POST /api/cartesia/agent-webhook
 *
 * Receives Cartesia Managed Agent call lifecycle events:
 * call_started, call_completed, call_failed, call_turn, post_call_analysis.
 *
 * Security:
 * - Verifies x-webhook-secret using constant-time comparison against CARTESIA_WEBHOOK_SECRET.
 * - Deduplicates repeated deliveries using webhook_request_id.
 * - Attributes voice agent minutes & token usage into UsageRecord.
 * - Automatically purges raw Cartesia call recordings/transcripts via DELETE /agents/calls/{call_id}
 *   when CARTESIA_AGENT_RECORDING_REDACT_ON_COMPLETE is enabled.
 */
export async function POST(req: NextRequest) {
  const expectedSecret = EnvConfig.getCartesiaWebhookSecret();
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "Webhook endpoint disabled: CARTESIA_WEBHOOK_SECRET not configured." },
      { status: 503 }
    );
  }

  const providedSecret = req.headers.get("x-webhook-secret") || "";
  if (!providedSecret || !timingSafeMatch(providedSecret, expectedSecret)) {
    return NextResponse.json({ error: "Unauthorized webhook signature." }, { status: 401 });
  }

  let event: {
    type?: string;
    call_id?: string;
    agent_id?: string;
    webhook_id?: string;
    webhook_request_id?: string;
    timestamp?: string;
    duration_seconds?: number;
    dynamic_variables?: Record<string, string>;
    usage?: {
      model_id?: string;
      input_tokens?: number;
      output_tokens?: number;
      cost_usd?: number;
    };
  };

  try {
    event = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON webhook payload." }, { status: 400 });
  }

  const webhookReqId = event.webhook_request_id;
  if (webhookReqId) {
    const existing = await db.auditEvent.findFirst({
      where: {
        action: "CARTESIA_WEBHOOK_PROCESSED",
        details: { contains: webhookReqId },
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json({ ok: true, deduplicated: true });
    }
  }

  const interviewId = event.dynamic_variables?.veyrai_interview_id || null;
  let interviewOwnerId: string | null = null;
  let interviewOrgId: string | null = null;
  let interviewType: string | null = null;

  if (interviewId) {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: { id: true, userId: true, orgId: true, interviewType: true },
    });
    if (interview) {
      interviewOwnerId = interview.userId;
      interviewOrgId = interview.orgId;
      interviewType = interview.interviewType;
    }
  }

  await db.auditEvent.create({
    data: {
      userId: interviewOwnerId,
      orgId: interviewOrgId,
      action: "CARTESIA_WEBHOOK_PROCESSED",
      details: JSON.stringify({
        type: event.type,
        callId: event.call_id,
        agentId: event.agent_id,
        webhookRequestId: webhookReqId || null,
        interviewId,
        timestamp: event.timestamp || new Date().toISOString(),
      }),
    },
  }).catch(() => {});

  if (interviewId && event.call_id) {
    await db.interviewEvent.create({
      data: {
        interviewId,
        eventType: `CARTESIA_${String(event.type || "EVENT").toUpperCase()}`,
        payload: JSON.stringify({
          callId: event.call_id,
          agentId: event.agent_id,
          durationSeconds: event.duration_seconds ?? null,
        }),
      },
    }).catch(() => {});
  }

  // Attribute billed Managed Agent minutes & LLM cost upon call completion
  if (event.type === "call_completed" && event.call_id) {
    const durationMinutes = Math.max(1, Math.ceil((event.duration_seconds || 60) / 60));
    const platformCostUsd = Number((durationMinutes * 0.03).toFixed(4));

    await CartesiaUsageMonitor.recordUsageAttribution({
      candidateId: interviewOwnerId,
      interviewId,
      organizationId: interviewOrgId,
      interviewType,
      provider: "cartesia_managed_agent",
      model: event.usage?.model_id || "cartesia-managed-llm",
      feature: "voice_agent_session",
      metric: "CARTESIA_AGENT_MINUTES",
      quantity: durationMinutes,
      costUsd: platformCostUsd + (event.usage?.cost_usd || 0),
      metadata: {
        callId: event.call_id,
        inputTokens: event.usage?.input_tokens ?? null,
        outputTokens: event.usage?.output_tokens ?? null,
      },
    });

    // Privacy safeguard: Purge raw audio/transcript from Cartesia once completed
    if (EnvConfig.isCartesiaRecordingRedactOnComplete()) {
      const redaction = await CartesiaManagedAgentProvider.redactAndDeleteAgentCall(event.call_id);
      if (interviewId) {
        await db.interviewEvent.create({
          data: {
            interviewId,
            eventType: "CARTESIA_CALL_REDACTED",
            payload: JSON.stringify(redaction),
          },
        }).catch(() => {});
      }
    }
  }

  return NextResponse.json({ ok: true, receivedType: event.type || "unknown" });
}
