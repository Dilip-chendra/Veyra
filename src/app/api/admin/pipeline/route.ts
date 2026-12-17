import { z } from "zod";
import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  ALL_COMMERCIAL_PIPELINE_STAGES,
  computePipelineSummary,
  parseLeadPrivateMetadata,
  serializeLeadPrivateMetadata,
} from "../../../../lib/services/crmPipelineMeta.ts";
import {
  isFounderActor,
  normalizeOrganizationType,
} from "../../../../lib/services/tenantAccessService.ts";
import {
  handleTenantRouteError,
  tenantJsonResponse,
} from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

// Supports all 14 Section 18 stages + legacy aliases (including DEMO_PREPARED, AGREEMENT_IN_DISCUSSION, PAYING_CUSTOMER, CUSTOMER_CONVERTED, RENEWAL, CLOSED)
const COMMERCIAL_PIPELINE_STAGES = ALL_COMMERCIAL_PIPELINE_STAGES;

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

    const rawLeads = await db.commercialLead.findMany({
      orderBy: [{ followUpDate: "asc" }, { createdAt: "desc" }],
      take: 200,
    });
    const summary = computePipelineSummary(rawLeads);
    const url = new URL(req.url);
    const stageFilter = (url.searchParams.get("stage") || "").trim();
    const industryFilter = (url.searchParams.get("industry") || "").trim().toLowerCase();
    const ownerFilter = (url.searchParams.get("owner") || "").trim().toLowerCase();
    const viewFilter = (url.searchParams.get("view") || "").trim().toLowerCase();

    const filteredLeads = summary.leads.filter((l: any) => {
      if (stageFilter && l.stage !== stageFilter) return false;
      if (industryFilter && !String(l.industry || l.organizationType || "").toLowerCase().includes(industryFilter)) {
        return false;
      }
      if (ownerFilter && !String(l.assignedOwner || "").toLowerCase().includes(ownerFilter)) return false;
      if (viewFilter === "overdue" && !l.isOverdue) return false;
      if (viewFilter === "active_pilots" && l.stage !== "PILOT_APPROVED" && l.stage !== "PILOT_ACTIVE") return false;
      if (viewFilter === "scheduled_demos" && l.stage !== "DEMO_SCHEDULED" && l.stage !== "DEMO_PREPARED") {
        return false;
      }
      if (viewFilter === "attention" && !l.needsAttention) return false;
      return true;
    });

    return tenantJsonResponse(
      {
        leads: filteredLeads,
        stageCounts: summary.stageCounts,
        stages: summary.stages,
        summaryViews: summary.summaryViews,
      },
      200
    );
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
  industry: z.string().trim().max(80).nullable().optional(),
  businessRequirements: z.string().trim().max(500).nullable().optional(),
  assignedOwner: z.string().trim().max(80).nullable().optional(),
  pilotStatus: z.string().trim().max(60).nullable().optional(),
  lastInteractionAt: z.string().trim().max(40).nullable().optional(),
  outcomeReason: z.string().trim().max(200).nullable().optional(),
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
        { error: parsed.error.issues[0]?.message || "Invalid lead payload" },
        400
      );
    }

    const serializedNotes = serializeLeadPrivateMetadata({
      notes: parsed.data.privateNotes,
      industry: parsed.data.industry,
      businessRequirements: parsed.data.businessRequirements,
      assignedOwner: parsed.data.assignedOwner,
      pilotStatus: parsed.data.pilotStatus,
      lastInteractionAt: parsed.data.lastInteractionAt || new Date().toISOString(),
      outcomeReason: parsed.data.outcomeReason,
    });

    const created = await db.commercialLead.create({
      data: {
        organizationName: parsed.data.organizationName,
        organizationType: normalizeOrganizationType(parsed.data.organizationType),
        contactName: parsed.data.contactName || null,
        contactEmail: parsed.data.contactEmail ? parsed.data.contactEmail.toLowerCase() : null,
        stage: parsed.data.stage,
        privateNotes: serializedNotes,
        followUpDate: parsed.data.followUpDate ? new Date(parsed.data.followUpDate) : null,
        sourceRequestId: parsed.data.sourceRequestId || null,
        demoPreviewId: parsed.data.demoPreviewId || null,
        linkedOrgId: parsed.data.linkedOrgId || null,
        createdByUserId: session.userId,
      },
    });

    const enriched = computePipelineSummary([created]).leads[0];
    return tenantJsonResponse({ success: true, lead: enriched }, 201);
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
  industry: z.string().trim().max(80).nullable().optional(),
  businessRequirements: z.string().trim().max(500).nullable().optional(),
  assignedOwner: z.string().trim().max(80).nullable().optional(),
  pilotStatus: z.string().trim().max(60).nullable().optional(),
  lastInteractionAt: z.string().trim().max(40).nullable().optional(),
  outcomeReason: z.string().trim().max(200).nullable().optional(),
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

    const existing = await db.commercialLead.findUnique({ where: { id: parsed.data.id } });
    if (!existing) {
      return tenantJsonResponse({ error: "Lead not found" }, 404);
    }
    const prevMeta = parseLeadPrivateMetadata(existing.privateNotes);
    const mergedNotes = serializeLeadPrivateMetadata({
      notes: parsed.data.privateNotes !== undefined ? parsed.data.privateNotes : prevMeta.notes,
      industry: parsed.data.industry !== undefined ? parsed.data.industry : prevMeta.industry,
      businessRequirements:
        parsed.data.businessRequirements !== undefined
          ? parsed.data.businessRequirements
          : prevMeta.businessRequirements,
      assignedOwner:
        parsed.data.assignedOwner !== undefined ? parsed.data.assignedOwner : prevMeta.assignedOwner,
      pilotStatus: parsed.data.pilotStatus !== undefined ? parsed.data.pilotStatus : prevMeta.pilotStatus,
      lastInteractionAt:
        parsed.data.lastInteractionAt !== undefined
          ? parsed.data.lastInteractionAt
          : new Date().toISOString(),
      outcomeReason:
        parsed.data.outcomeReason !== undefined ? parsed.data.outcomeReason : prevMeta.outcomeReason,
    });

    const updated = await db.commercialLead.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.stage ? { stage: parsed.data.stage } : {}),
        privateNotes: mergedNotes,
        ...(parsed.data.followUpDate !== undefined
          ? { followUpDate: parsed.data.followUpDate ? new Date(parsed.data.followUpDate) : null }
          : {}),
        ...(parsed.data.demoPreviewId !== undefined ? { demoPreviewId: parsed.data.demoPreviewId } : {}),
        ...(parsed.data.linkedOrgId !== undefined ? { linkedOrgId: parsed.data.linkedOrgId } : {}),
      },
    });

    const enriched = computePipelineSummary([updated]).leads[0];
    return tenantJsonResponse({ success: true, lead: enriched }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/admin/pipeline");
  }
}
