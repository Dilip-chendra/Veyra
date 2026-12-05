import { NextResponse } from "next/server";
import {
  SITE_BASE_URL,
  STATIC_CONTENT_LASTMOD,
  getCategorySitemapEntries,
  getCompanySitemapEntries,
  getJobSitemapEntries,
  renderSitemapIndexXml,
} from "@/lib/seo/sitemaps";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const [jobs, cats, comps] = await Promise.all([
    getJobSitemapEntries().catch(() => []),
    getCategorySitemapEntries().catch(() => []),
    getCompanySitemapEntries().catch(() => []),
  ]);

  const maxDate = (items: Array<{ lastModified: Date }>) =>
    items.reduce((acc, it) => (it.lastModified > acc ? it.lastModified : acc), STATIC_CONTENT_LASTMOD);

  const xml = renderSitemapIndexXml([
    { url: `${SITE_BASE_URL}/sitemap-pages.xml`, lastModified: STATIC_CONTENT_LASTMOD },
    { url: `${SITE_BASE_URL}/sitemap-resources.xml`, lastModified: STATIC_CONTENT_LASTMOD },
    { url: `${SITE_BASE_URL}/sitemap-jobs.xml`, lastModified: maxDate(jobs) },
    { url: `${SITE_BASE_URL}/sitemap-categories.xml`, lastModified: maxDate(cats) },
    { url: `${SITE_BASE_URL}/sitemap-companies.xml`, lastModified: maxDate(comps) },
  ]);

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
