import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/product",
          "/features",
          "/how-it-works",
          "/ai-interviewer",
          "/coding-interview",
          "/system-design-interview",
          "/interview-prep",
          "/about",
          "/faq",
          "/contact",
          "/pricing",
          "/privacy",
          "/terms",
        ],
        disallow: [
          "/api/",
          "/dashboard",
          "/dashboard/",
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
          "/admin",
          "/admin/",
          "/onboarding",
          "/onboarding/",
          "/panel",
          "/panel/",
          "/forgot-password",
          "/reset-password",
          "/company/candidates",
        ],
      },
    ],
    sitemap: "https://veyrai.world/sitemap.xml",
    host: "https://veyrai.world",
  };
}
