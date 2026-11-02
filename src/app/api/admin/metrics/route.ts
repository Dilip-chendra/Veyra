import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { AdminService } from "@/lib/services/adminService";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const data = await AdminService.getSystemMetrics();
    return NextResponse.json(data);
  } catch (err: any) {
    const status = err.statusCode || 500;
    return NextResponse.json({ error: err.message || "Failed to fetch admin metrics" }, { status });
  }
}
