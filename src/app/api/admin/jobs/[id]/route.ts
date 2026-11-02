import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const { id } = await params;
    const body = await req.json();

    const updateData: any = {};
    if (body.title !== undefined) updateData.title = body.title.trim();
    if (body.status !== undefined) updateData.status = body.status;
    if (body.featured !== undefined) updateData.featured = Boolean(body.featured);
    if (body.hasReferral !== undefined) updateData.hasReferral = Boolean(body.hasReferral);
    if (body.referralNote !== undefined) updateData.referralNote = body.referralNote ? body.referralNote.trim() : null;
    if (body.location !== undefined) updateData.location = body.location;
    if (body.workMode !== undefined) updateData.workMode = body.workMode;
    if (body.employmentType !== undefined) updateData.employmentType = body.employmentType;
    if (body.experienceLevel !== undefined) updateData.experienceLevel = body.experienceLevel;
    if (body.salaryRange !== undefined) updateData.salaryRange = body.salaryRange;
    if (body.applicationUrl !== undefined) updateData.applicationUrl = body.applicationUrl;
    if (body.applicationDeadline !== undefined) {
      updateData.applicationDeadline = body.applicationDeadline ? new Date(body.applicationDeadline) : null;
    }
    if (body.lastVerifiedAt !== undefined) updateData.lastVerifiedAt = new Date();

    const job = await db.job.update({
      where: { id },
      data: updateData,
    });

    await db.adminAuditLog.create({
      data: {
        adminUserId: founder.userId,
        adminEmail: founder.email,
        action: "UPDATE_JOB",
        targetType: "JOB",
        targetId: id,
        metadata: JSON.stringify(updateData),
      },
    });

    return NextResponse.json({ success: true, job });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to update job" }, { status });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const { id } = await params;

    await db.job.delete({ where: { id } });

    await db.adminAuditLog.create({
      data: {
        adminUserId: founder.userId,
        adminEmail: founder.email,
        action: "DELETE_JOB",
        targetType: "JOB",
        targetId: id,
        metadata: JSON.stringify({ deletedAt: new Date().toISOString() }),
      },
    });

    return NextResponse.json({ success: true, message: "Job deleted successfully" });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Failed to delete job" }, { status });
  }
}
