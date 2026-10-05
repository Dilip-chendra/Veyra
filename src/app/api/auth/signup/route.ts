import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Name, email, and password are required" }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters long" }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 });
    }

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    
    // ATOMIC TRANSACTION: Both user and candidateProfile are created together
    // PUBLIC SIGNUP MUST ALWAYS BE CANDIDATE. Never trust body.role.
    const user = await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: "CANDIDATE",
        },
      });

      await tx.candidateProfile.create({
        data: {
          userId: newUser.id,
          targetRole: "Software Engineer",
          experienceLevel: "Mid-Level",
        },
      });

      // Grant exactly 3 free interview credits on signup
      await tx.interviewEntitlement.createMany({
        data: [
          { userId: newUser.id, source: "FREE", status: "AVAILABLE" },
          { userId: newUser.id, source: "FREE", status: "AVAILABLE" },
          { userId: newUser.id, source: "FREE", status: "AVAILABLE" },
        ],
      });

      return newUser;
    });

    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as any,
    });

    const res = NextResponse.json({
      success: true,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
    const cookie = setSessionCookie(token);
    res.cookies.set(cookie.name, cookie.value, cookie);
    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to create account" }, { status: 500 });
  }
}
