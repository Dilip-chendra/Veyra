import { NextRequest, NextResponse } from "next/server";
import { getPublicOrganizationPortalBySlug } from "../../../../../lib/services/organizationProvisioningService.ts";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const portal = await getPublicOrganizationPortalBySlug(slug);
    if (!portal) {
      return NextResponse.json(
        { error: "Platform not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { organization: portal },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    console.error("[GET /api/org/public/[slug]]", err);
    return NextResponse.json(
      { error: "Unable to load platform details." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
