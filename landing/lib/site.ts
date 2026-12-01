// Canonical production origin — single source of truth for metadata,
// robots.txt and sitemap.xml. NEXT_PUBLIC_SITE_URL overrides it for
// previews/staging.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://markloop.tech";
