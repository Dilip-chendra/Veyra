import crypto from "crypto";
import { z } from "zod";
import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  isFounderActor,
  normalizeOrganizationType,
  parseEnabledFeatures,
  sanitizeOrganizationBrandInput,
} from "../../../../lib/services/tenantAccessService.ts";
import {
  handleTenantRouteError,
  tenantJsonResponse,
} from "../../../../lib/services/tenantHttpHelpers.ts";
import { recordServerMilestoneSafe } from "../../../../lib/services/siteAnalyticsService.ts";

export const runtime = "nodejs";

function hashDemoToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

const createDemoSchema = z.object({
  organizationName: z.string().trim().min(2).max(100),
  organizationType: z.string().trim().max(60).optional(),
  logoUrl: z.string().trim().max(2_900_000).nullable().optional(),
  primaryColor: z.string().trim().max(24).optional(),
  secondaryColor: z.string().trim().max(24).optional(),
  aiInterviewerName: z.string().trim().max(60).optional(),
  welcomeMessage: z.string().trim().max(280).nullable().optional(),
  enabledFeatures: z.array(z.string().trim().max(40)).max(10).optional(),
  expiresInDays: z.number().int().min(1).max(60).default(14),
});

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);
    if (!isFounderActor(session)) {
      return tenantJsonResponse({ error: "Forbidden: Founder access required." }, 403);
    }

    const demos = await db.customerDemoPreview.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        organizationName: true,
        organizationType: true,
        primaryColor: true,
        secondaryColor: true,
        aiInterviewerName: true,
        welcomeMessage: true,
        enabledFeaturesJson: true,
        status: true,
        expiresAt: true,
        viewCount: true,
        lastViewedAt: true,
        createdAt: true,
      },
    });

    return tenantJsonResponse(
      {
        demos: demos.map((d) => ({
          ...d,
          enabledFeatures: parseEnabledFeatures(d.enabledFeaturesJson),
          isExpired: d.expiresAt.getTime() <= Date.now(),
        })),
      },
      200
    );
  } catch (err) {
    return handleTenantRouteError(err, "GET /api/admin/demos");
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);
    if (!isFounderActor(session)) {
      return tenantJsonResponse({ error: "Forbidden: Founder access required." }, 403);
    }

    const body = await req.json();
    const parsed = createDemoSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid demo payload" },
        400
      );
    }

    const sanitized = sanitizeOrganizationBrandInput({
      displayName: parsed.data.organizationName,
      logoUrl: parsed.data.logoUrl ?? null,
      primaryColor: parsed.data.primaryColor || "#4F46E5",
      secondaryColor: parsed.data.secondaryColor || "#FFE57F",
      aiInterviewerName: parsed.data.aiInterviewerName || "Elena Rostova",
      welcomeMessage: parsed.data.welcomeMessage ?? null,
    });
    if (!sanitized.ok) {
      return tenantJsonResponse({ error: sanitized.error }, 400);
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = hashDemoToken(rawToken);
    const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 86400_000);
    const features = parsed.data.enabledFeatures?.length
      ? parseEnabledFeatures(parsed.data.enabledFeatures)
      : ["VOICE_INTERVIEWS", "LIVE_CODING", "SCORE_REPORTS"];

    const created = await db.customerDemoPreview.create({
      data: {
        tokenHash,
        organizationName: sanitized.brand.displayName || parsed.data.organizationName.trim(),
        organizationType: normalizeOrganizationType(parsed.data.organizationType),
        logoUrl: sanitized.brand.logoUrl,
        primaryColor: sanitized.brand.primaryColor || "#4F46E5",
        secondaryColor: sanitized.brand.secondaryColor || "#FFE57F",
        aiInterviewerName: sanitized.brand.aiInterviewerName || "Elena Rostova",
        welcomeMessage: sanitized.brand.welcomeMessage,
        enabledFeaturesJson: JSON.stringify(features),
        status: "ACTIVE",
        expiresAt,
        createdByUserId: session.userId,
      },
    });

    recordServerMilestoneSafe("demo_created").catch(() => null);
    const origin = new URL(req.url).origin;

    return tenantJsonResponse(
      {
        success: true,
        demo: {
          id: created.id,
          organizationName: created.organizationName,
          organizationType: created.organizationType,
          status: created.status,
          expiresAt: created.expiresAt,
        },
        shareUrl: `${origin}/demo/${rawToken}`,
        demoPath: `/demo/${rawToken}`,
      },
      201
    );
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/admin/demos");
  }
}

const patchDemoSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["ACTIVE", "REVOKED"]).optional(),
  extendDays: z.number().int().min(1).max(60).optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);
    if (!isFounderActor(session)) {
      return tenantJsonResponse({ error: "Forbidden: Founder access required." }, 403);
    }

    const body = await req.json();
    const parsed = patchDemoSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse({ error: "Invalid demo update payload" }, 400);
    }

    const updated = await db.customerDemoPreview.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.extendDays
          ? { expiresAt: new Date(Date.now() + parsed.data.extendDays * 86400_000) }
          : {}),
      },
    });

    return tenantJsonResponse({ success: true, demo: updated }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/admin/demos");
  }
}
