import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const commonAllows = [
    "/",
    "/jobs",
    "/jobs/",
    "/jobs/*",
    "/refer-and-earn",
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
    "/interview-prep",
    "/product",
    "/features",
    "/how-it-works",
    "/pricing",
    "/careers",
    "/careers/*",
    "/about",
    "/faq",
    "/contact",
    "/privacy",
    "/terms",
    "/blog",
    "/blog/*",
    "/tools",
    "/tools/*",
    "/resume-based-interview-practice",
    "/resume-intelligence",
    "/developers",
    "/students",
    "/business",
    "/white-label",
    "/white-label/*",
    "/create-organization",
    "/solutions/*",
    "/partners",
    "/book-demo",
    "/behavioral-ai-interview",
    "/ai-interview-feedback",
    "/interview-readiness-checklist",
    "/llms.txt",
    "/llms-full.txt",
    "/sitemap.xml",
    "/sitemap-index.xml",
    "/aba0f6d003a7494398d42609ff3e17a7.txt",
  ];

  const commonDisallows = [
    "/api/",
    "/admin",
    "/admin/",
    "/dashboard",
    "/dashboard/",
    "/coding",
    "/coding/",
    "/system-design",
    "/system-design/",
    "/projects",
    "/projects/",
    "/resumes",
    "/resumes/",
    "/skills",
    "/skills/",
    "/company",
    "/company/",
    "/panel",
    "/panel/",
    "/interviews/",
    "/practice",
    "/practice/",
    "/profile",
    "/profile/",
    "/progress",
    "/progress/",
    "/sessions",
    "/sessions/",
    "/settings",
    "/settings/",
    "/onboarding",
    "/onboarding/",
    "/forgot-password",
    "/reset-password",
    "/r/",
    "/referral/",
  ];

  return {
    rules: [
      // 1. General Web & Search Crawlers
      {
        userAgent: "*",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 2. Google Search & AI Overviews
      {
        userAgent: "Googlebot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 3. Bing & Microsoft Copilot Search
      {
        userAgent: "Bingbot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 4. OpenAI Search Discovery (SearchGPT & ChatGPT Search Answers)
      {
        userAgent: "OAI-SearchBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 5. ChatGPT User-Triggered Browsing
      {
        userAgent: "ChatGPT-User",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 6. Perplexity AI Search Crawler
      {
        userAgent: "PerplexityBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 7. Applebot (Apple Intelligence & Siri Web Search)
      {
        userAgent: "Applebot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 8. Anthropic Search & User Fetch Crawlers
      {
        userAgent: "Claude-SearchBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      {
        userAgent: "Claude-User",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      // 9. Model-Training Crawlers (explicitly separated from search discovery)
      {
        userAgent: "GPTBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
      {
        userAgent: "ClaudeBot",
        allow: commonAllows,
        disallow: commonDisallows,
      },
    ],
    sitemap: "https://veyrai.world/sitemap.xml",
    host: "https://veyrai.world",
  };
}
