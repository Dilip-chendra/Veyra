import { NextResponse } from "next/server";
import { getCategorySitemapEntries, renderUrlSetXml } from "@/lib/seo/sitemaps";

export const dynamic = "force-dynamic";
export const revalidate = 300;

export async function GET() {
  const entries = await getCategorySitemapEntries();
  const xml = renderUrlSetXml(entries);
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
