import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);

    const [companies, categories] = await Promise.all([
      db.company.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          logoSourceType: true,
          logoStatus: true,
          logoIsManuallyManaged: true,
          websiteUrl: true,
          domain: true,
          description: true,
          industry: true,
          headquarters: true,
          linkedinUrl: true,
        },
      }),
      db.jobCategory.findMany({
        orderBy: { order: "asc" },
        select: { id: true, name: true, slug: true },
      }),
    ]);

    return NextResponse.json({ companies, categories });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to load job metadata" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);
    const body = await req.json();

    if (!body.name || !body.name.trim()) {
      return NextResponse.json({ error: "Company name is required" }, { status: 400 });
    }

    const name = body.name.trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

    let existing = await db.company.findUnique({ where: { slug } });
    if (existing) {
      // If branding updates are provided and existing company is not manually managed
      const updateData: any = {};
      if (body.logoUrl && !existing.logoIsManuallyManaged) {
        updateData.logoUrl = body.logoUrl;
        updateData.logoSourceType = body.logoSourceType || "official_website";
        updateData.logoSourceUrl = body.logoSourceUrl || body.websiteUrl;
        updateData.logoStatus = body.logoStatus || "FOUND";
        updateData.logoLastFetchedAt = new Date();
      }
      if (body.websiteUrl && !existing.websiteUrl) updateData.websiteUrl = body.websiteUrl;
      if (body.description && (!existing.description || existing.description.includes("technology company careers"))) {
        updateData.description = body.description;
      }
      if (body.domain && !existing.domain) updateData.domain = body.domain;
      if (body.linkedinUrl && !existing.linkedinUrl) updateData.linkedinUrl = body.linkedinUrl;

      if (Object.keys(updateData).length > 0) {
        existing = await db.company.update({
          where: { id: existing.id },
          data: updateData,
        });
      }

      return NextResponse.json({ success: true, company: existing });
    }

    const company = await db.company.create({
      data: {
        name,
        slug,
        logoUrl: body.logoUrl || null,
        logoSourceType: body.logoSourceType || null,
        logoSourceUrl: body.logoSourceUrl || null,
        domain: body.domain || null,
        logoStatus: body.logoStatus || (body.logoUrl ? "FOUND" : "NOT_FOUND"),
        logoLastFetchedAt: body.logoUrl ? new Date() : null,
        websiteUrl: body.websiteUrl || null,
        careersUrl: body.careersUrl || null,
        description: body.description || `${name} technology company careers.`,
        headquarters: body.headquarters || "India / Global",
        industry: body.industry || "Technology",
        linkedinUrl: body.linkedinUrl || null,
        verified: true,
      },
    });

    return NextResponse.json({ success: true, company });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to create company" }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);
    const body = await req.json();

    if (!body.companyId) {
      return NextResponse.json({ error: "companyId is required" }, { status: 400 });
    }

    const updateData: any = {};
    if (body.logoUrl !== undefined) updateData.logoUrl = body.logoUrl;
    if (body.logoSourceType !== undefined) updateData.logoSourceType = body.logoSourceType;
    if (body.logoSourceUrl !== undefined) updateData.logoSourceUrl = body.logoSourceUrl;
    if (body.logoStatus !== undefined) updateData.logoStatus = body.logoStatus;
    if (body.logoIsManuallyManaged !== undefined) updateData.logoIsManuallyManaged = Boolean(body.logoIsManuallyManaged);
    if (body.websiteUrl !== undefined) updateData.websiteUrl = body.websiteUrl;
    if (body.domain !== undefined) updateData.domain = body.domain;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.industry !== undefined) updateData.industry = body.industry;
    if (body.headquarters !== undefined) updateData.headquarters = body.headquarters;
    if (body.linkedinUrl !== undefined) updateData.linkedinUrl = body.linkedinUrl;

    if (body.logoUrl) {
      updateData.logoLastFetchedAt = new Date();
    }

    const company = await db.company.update({
      where: { id: body.companyId },
      data: updateData,
    });

    return NextResponse.json({ success: true, company });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to update company branding" }, { status });
  }
}
