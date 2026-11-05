import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertJobsAdmin(req);

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const companyName = (formData.get("companyName") as string) || "company";
    const companyId = formData.get("companyId") as string | null;

    if (!file) {
      return NextResponse.json({ error: "No logo file provided" }, { status: 400 });
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "File size exceeds 5MB limit" }, { status: 400 });
    }

    const mime = file.type.toLowerCase();
    const fileNameLower = file.name.toLowerCase();
    let ext = "png";
    let finalMime = "image/png";

    if (mime.includes("svg") || fileNameLower.endsWith(".svg")) {
      ext = "svg";
      finalMime = "image/svg+xml";
    } else if (mime.includes("webp") || fileNameLower.endsWith(".webp")) {
      ext = "webp";
      finalMime = "image/webp";
    } else if (mime.includes("jpeg") || mime.includes("jpg") || fileNameLower.endsWith(".jpg") || fileNameLower.endsWith(".jpeg")) {
      ext = "jpg";
      finalMime = "image/jpeg";
    } else if (mime.includes("png") || fileNameLower.endsWith(".png")) {
      ext = "png";
      finalMime = "image/png";
    } else if (mime.includes("ico") || fileNameLower.endsWith(".ico")) {
      ext = "ico";
      finalMime = "image/x-icon";
    } else {
      return NextResponse.json(
        { error: "Unsupported image format. Please upload PNG, SVG, WebP, or JPG." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Sanitize SVG
    if (ext === "svg") {
      const text = buffer.toString("utf-8").toLowerCase();
      if (text.includes("<script") || text.includes("javascript:") || text.includes("onload=") || text.includes("onerror=")) {
        return NextResponse.json({ error: "SVG contains unsafe script execution attributes" }, { status: 400 });
      }
    }

    // Convert to a self-contained Base64 Data URL.
    // This runs 100% reliably in Vercel serverless functions without read-only filesystem errors (ENOENT/EROFS),
    // and stores permanently in PostgreSQL.
    const base64Data = buffer.toString("base64");
    const logoUrl = `data:${finalMime};base64,${base64Data}`;

    // If companyId was provided, update the Company record in DB
    if (companyId) {
      await db.company.update({
        where: { id: companyId },
        data: {
          logoUrl,
          logoSourceType: "manual",
          logoStatus: "VERIFIED",
          logoIsManuallyManaged: true,
          logoVerifiedAt: new Date(),
        },
      });
    }

    return NextResponse.json({
      success: true,
      logoUrl,
      sourceType: "manual",
      message: "Logo uploaded and saved successfully.",
    });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to upload logo" }, { status });
  }
}
