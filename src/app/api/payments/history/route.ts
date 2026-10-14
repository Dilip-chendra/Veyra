import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const orders = await db.paymentOrder.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        razorpayOrderId: true,
        amount: true,
        currency: true,
        status: true,
        purpose: true,
        productId: true,
        credits: true,
        paidAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      orders,
    });
  } catch (error: any) {
    console.error("[Payments History Error]:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch payment history" },
      { status: 500 }
    );
  }
}
