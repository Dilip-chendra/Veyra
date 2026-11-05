import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { CompanyBrandingService } from "@/lib/services/companyBrandingService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    // 1. Leadership Admin Authorization Check (Founder & Co-Founder)
    await FounderAuthorizationService.assertJobsAdmin(req);

    // 2. Parse payload
    const body = await req.json();
    const { jobUrl, companyName, companyId, websiteUrl, mode } = body;

    let targetCompanyName = companyName;
    let targetWebsiteUrl = websiteUrl;

    // 3. If companyId is passed, inspect existing company record
    if (companyId) {
      const existingCompany = await db.company.findUnique({
        where: { id: companyId },
      });

      if (existingCompany) {
        if (!targetCompanyName) targetCompanyName = existingCompany.name;
        if (!targetWebsiteUrl) targetWebsiteUrl = existingCompany.websiteUrl || undefined;

        // If the company already has a manually managed logo, preserve it
        if (existingCompany.logoIsManuallyManaged && existingCompany.logoUrl) {
          return NextResponse.json({
            success: true,
            company: {
              name: existingCompany.name,
              domain: existingCompany.domain,
              websiteUrl: existingCompany.websiteUrl,
              logoUrl: existingCompany.logoUrl,
              logoSourceType: existingCompany.logoSourceType || "manual",
              logoStatus: existingCompany.logoStatus || "VERIFIED",
              description: existingCompany.description,
              industry: existingCompany.industry,
              headquarters: existingCompany.headquarters,
              linkedinUrl: existingCompany.linkedinUrl,
            },
            atsDetected: false,
            confidence: "HIGH",
            message: "Company logo is manually managed and preserved.",
          });
        }
      }
    }

    // 4. Run deterministic logo & branding discovery
    const discoveryResult = await CompanyBrandingService.discoverBranding({
      jobUrl,
      companyName: targetCompanyName,
      websiteUrl: targetWebsiteUrl,
    });

    return NextResponse.json(discoveryResult);
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to discover company branding",
      },
      { status }
    );
  }
}
