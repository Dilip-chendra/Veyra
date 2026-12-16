import { z } from "zod";
import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  isFounderActor,
  normalizeOrganizationType,
} from "../../../../lib/services/tenantAccessService.ts";
import {
  handleTenantRouteError,
  tenantJsonResponse,
} from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const COMMERCIAL_PIPELINE_STAGES = [
  "NEW_ENQUIRY",
  "CONTACTED",
  "DEMO_SCHEDULED",
  "DEMO_PREPARED",
  "DEMO_COMPLETED",
  "PILOT_PROPOSED",
  "PILOT_APPROVED",
  "PILOT_ACTIVE",
  "AGREEMENT_IN_DISCUSSION",
  "PAYING_CUSTOMER",
  "CUSTOMER_CONVERTED",
  "RENEWAL",
  "CLOSED",
] as const;

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);
    if (!isFounderActor(session)) {
      return tenantJsonResponse(
        { error: "Forbidden: Commercial pipeline strictly requires verified Founder access." },
        403
      );
    }

    const leads = await db.commercialLead.findMany({
      orderBy: [{ followUpDate: "asc" }, { createdAt: "desc" }],
      take: 200,
    });

    const stageCounts: Record<string, number> = {};
    for (const s of COMMERCIAL_PIPELINE_STAGES) stageCounts[s] = 0;
    for (const l of leads) {
      stageCounts[l.stage] = (stageCounts[l.stage] || 0) + 1;
    }

    return tenantJsonResponse({ leads, stageCounts, stages: COMMERCIAL_PIPELINE_STAGES }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "GET /api/admin/pipeline");
  }
}

const createLeadSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  organizationType: z.string().trim().max(60).optional(),
  contactName: z.string().trim().max(100).nullable().optional(),
  contactEmail: z.string().trim().email().max(160).nullable().optional().or(z.literal("")),
  stage: z.enum(COMMERCIAL_PIPELINE_STAGES).default("NEW_ENQUIRY"),
  privateNotes: z.string().trim().max(2000).nullable().optional(),
  followUpDate: z.string().trim().nullable().optional(),
  sourceRequestId: z.string().trim().nullable().optional(),
  demoPreviewId: z.string().trim().nullable().optional(),
  linkedOrgId: z.string().trim().nullable().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);
    if (!isFounderActor(session)) {
      return tenantJsonResponse(
        { error: "Forbidden: Commercial pipeline strictly requires verified Founder access." },
        403
      );
    }

    const body = await req.json();
    const parsed = createLeadSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.errors[0]?.message || "Invalid lead payload" },
        400
      );
    }

    const created = await db.commercialLead.create({
      data: {
        organizationName: parsed.data.organizationName,
        organizationType: normalizeOrganizationType(parsed.data.organizationType),
        contactName: parsed.data.contactName || null,
        contactEmail: parsed.data.contactEmail ? parsed.data.contactEmail.toLowerCase() : null,
        stage: parsed.data.stage,
        privateNotes: parsed.data.privateNotes || null,
        followUpDate: parsed.data.followUpDate ? new Date(parsed.data.followUpDate) : null,
        sourceRequestId: parsed.data.sourceRequestId || null,
        demoPreviewId: parsed.data.demoPreviewId || null,
        linkedOrgId: parsed.data.linkedOrgId || null,
        createdByUserId: session.userId,
      },
    });

    return tenantJsonResponse({ success: true, lead: created }, 201);
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/admin/pipeline");
  }
}

const patchLeadSchema = z.object({
  id: z.string().trim().min(1),
  stage: z.enum(COMMERCIAL_PIPELINE_STAGES).optional(),
  privateNotes: z.string().trim().max(2000).nullable().optional(),
  followUpDate: z.string().trim().nullable().optional(),
  demoPreviewId: z.string().trim().nullable().optional(),
  linkedOrgId: z.string().trim().nullable().optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);
    if (!isFounderActor(session)) {
      return tenantJsonResponse(
        { error: "Forbidden: Commercial pipeline strictly requires verified Founder access." },
        403
      );
    }

    const body = await req.json();
    const parsed = patchLeadSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse({ error: "Invalid lead update payload" }, 400);
    }

    const updated = await db.commercialLead.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.stage ? { stage: parsed.data.stage } : {}),
        ...(parsed.data.privateNotes !== undefined ? { privateNotes: parsed.data.privateNotes } : {}),
        ...(parsed.data.followUpDate !== undefined
          ? { followUpDate: parsed.data.followUpDate ? new Date(parsed.data.followUpDate) : null }
          : {}),
        ...(parsed.data.demoPreviewId !== undefined ? { demoPreviewId: parsed.data.demoPreviewId } : {}),
        ...(parsed.data.linkedOrgId !== undefined ? { linkedOrgId: parsed.data.linkedOrgId } : {}),
      },
    });

    return tenantJsonResponse({ success: true, lead: updated }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/admin/pipeline");
  }
}
