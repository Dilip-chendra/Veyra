export interface BreadcrumbItemInput {
  name: string;
  path: string;
}

const SITE_BASE_URL = "https://veyrai.world";

/**
 * Generates canonical Schema.org BreadcrumbList JSON-LD for public pages.
 */
export function buildBreadcrumbSchema(items: BreadcrumbItemInput[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.path === "/" || item.path === "" ? SITE_BASE_URL : `${SITE_BASE_URL}${item.path}`,
    })),
  };
}
