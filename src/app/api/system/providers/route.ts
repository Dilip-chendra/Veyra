import { NextResponse } from "next/server";
import { AIProviderRegistry } from "@/lib/ai/providerRegistry";

export const runtime = "nodejs";
export const revalidate = 300;

export async function GET() {
  const grouped = AIProviderRegistry.getProvidersByCategory();
  return NextResponse.json(
    {
      success: true,
      activeCount: AIProviderRegistry.getActiveProviders().length,
      providers: AIProviderRegistry.getAllProviders(),
      categories: grouped,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
