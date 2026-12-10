import { NextResponse } from "next/server";
import { getPageSitemapEntries, renderUrlSetXml } from "@/lib/seo/sitemaps";

export const dynamic = "force-static";
export const revalidate = 3600;

export async function GET() {
  const xml = renderUrlSetXml(getPageSitemapEntries());
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200",
    },
  });
}
