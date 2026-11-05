import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ user: null });
  }

  const { db } = await import("@/lib/db");
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      phone: true,
      phoneVerified: true,
      emailVerified: true,
      trustState: true,
    },
  });

  if (user) {
    const normalizedEmail = user.email.toLowerCase().trim();
    if (normalizedEmail === "dilip.madagari@gmail.com") {
      user.role = "ADMIN";
      if (!user.emailVerified) {
        user.emailVerified = new Date();
      }
    } else if (normalizedEmail === "sudhavalli.ommurali@gmail.com" || user.role === "COFOUNDER") {
      user.role = "COFOUNDER";
      if (!user.emailVerified) {
        user.emailVerified = new Date();
      }
    }
  }

  return NextResponse.json({
    user: user || session,
  });
}
