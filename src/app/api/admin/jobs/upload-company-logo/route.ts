import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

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
    let ext = "png";
    if (mime.includes("svg") || file.name.toLowerCase().endsWith(".svg")) ext = "svg";
    else if (mime.includes("webp") || file.name.toLowerCase().endsWith(".webp")) ext = "webp";
    else if (mime.includes("jpeg") || mime.includes("jpg") || file.name.toLowerCase().endsWith(".jpg")) ext = "jpg";
    else if (mime.includes("png") || file.name.toLowerCase().endsWith(".png")) ext = "png";
    else {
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

    const uploadDir = path.join(process.cwd(), "public", "logos", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const safeSlug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const hash = crypto.createHash("md5").update(buffer).digest("hex").slice(0, 8);
    const filename = `${safeSlug}-${hash}.${ext}`;
    const filePath = path.join(uploadDir, filename);

    await fs.writeFile(filePath, buffer);
    const logoUrl = `/logos/uploads/${filename}`;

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
