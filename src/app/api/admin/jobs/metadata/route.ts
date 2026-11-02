import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

    const [companies, categories] = await Promise.all([
      db.company.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true, logoUrl: true },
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
    await FounderAuthorizationService.assertFounder(req);
    const body = await req.json();

    if (!body.name || !body.name.trim()) {
      return NextResponse.json({ error: "Company name is required" }, { status: 400 });
    }

    const name = body.name.trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

    let existing = await db.company.findUnique({ where: { slug } });
    if (existing) {
      return NextResponse.json({ success: true, company: existing });
    }

    const company = await db.company.create({
      data: {
        name,
        slug,
        websiteUrl: body.websiteUrl || null,
        careersUrl: body.careersUrl || null,
        description: body.description || `${name} technology company careers.`,
        headquarters: body.headquarters || "India / Global",
        verified: true,
      },
    });

    return NextResponse.json({ success: true, company });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to create company" }, { status });
  }
}
