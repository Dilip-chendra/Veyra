import { NextResponse } from "next/server";
import { getResourceSitemapEntries, renderUrlSetXml } from "@/lib/seo/sitemaps";

export const dynamic = "force-static";
export const revalidate = 3600;

export async function GET() {
  const xml = renderUrlSetXml(getResourceSitemapEntries());
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200",
    },
  });
}
