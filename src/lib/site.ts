/** Absolute base URL of the site (used for metadata, sitemap, share links). */
export function siteUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}
