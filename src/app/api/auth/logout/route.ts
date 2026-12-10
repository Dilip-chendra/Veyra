import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";

export async function POST(req: NextRequest) {
  const token = req.cookies.get("veyra_session")?.value;
  if (token) {
    SessionSecurityService.invalidateSessionCache(token);
    const hash = SessionSecurityService.hashSessionToken(token);
    const { db } = await import("@/lib/db");
    await db.sessionRecord.updateMany({
      where: { sessionTokenHash: hash },
      data: { isRevoked: true },
    }).catch(() => {});
  }

  const res = NextResponse.json({ success: true, message: "Logged out successfully" });
  const cookie = clearSessionCookie();
  res.cookies.set(cookie.name, cookie.value, cookie);
  return res;
}
