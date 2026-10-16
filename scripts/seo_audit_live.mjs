import fs from "fs";

async function auditLive() {
  const routes = [
    "/",
    "/ai-interview",
    "/ai-interviewer",
    "/ai-mock-interview",
    "/ai-interview-practice",
    "/technical-ai-interview",
    "/voice-ai-interviewer",
    "/ai-interview-for-students",
    "/ai-interview-for-developers",
    "/ai-interview-for-ai-ml-engineers",
    "/ai-interview-preparation",
    "/coding-interview",
    "/system-design-interview",
    "/pricing",
    "/about",
    "/faq",
    "/contact",
    "/careers",
    "/blog",
    "/blog/what-is-an-ai-interview",
    "/robots.txt",
    "/sitemap.xml",
  ];

  console.log(`Auditing ${routes.length} live routes on https://veyrai.world...`);
  const results = [];

  for (const r of routes) {
    try {
      const start = Date.now();
      const res = await fetch("https://veyrai.world" + r, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
        redirect: "manual",
      });
      const duration = Date.now() - start;
      const text = await res.text();

      const canonicalMatch = text.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
      const titleMatch = text.match(/<title>([^<]+)<\/title>/i);
      const descMatch = text.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
      const h1Match = text.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      const hasSchema = text.includes("application/ld+json");

      results.push({
        route: r,
        status: res.status,
        durationMs: duration,
        canonical: canonicalMatch ? canonicalMatch[1] : (r.endsWith(".txt") || r.endsWith(".xml") ? "N/A" : "MISSING"),
        title: titleMatch ? titleMatch[1].trim() : (r.endsWith(".txt") || r.endsWith(".xml") ? "N/A" : "MISSING"),
        hasDesc: !!descMatch || r.endsWith(".txt") || r.endsWith(".xml"),
        h1: h1Match ? h1Match[1].replace(/<[^>]+>/g, "").trim().substring(0, 35) : "NONE",
        hasSchema,
      });
    } catch (e) {
      results.push({ route: r, error: e.message });
    }
  }

  console.table(results);

  // Check www redirect
  try {
    const wwwRes = await fetch("https://www.veyrai.world/", { redirect: "manual" });
    console.log("www.veyrai.world -> status:", wwwRes.status, "Location:", wwwRes.headers.get("location"));
  } catch (err) {
    console.log("www redirect check notice:", err.message);
  }

  // Check http to https redirect
  try {
    const httpRes = await fetch("http://veyrai.world/", { redirect: "manual" });
    console.log("http://veyrai.world -> status:", httpRes.status, "Location:", httpRes.headers.get("location"));
  } catch (err) {
    console.log("http redirect check notice:", err.message);
  }
}

auditLive();
