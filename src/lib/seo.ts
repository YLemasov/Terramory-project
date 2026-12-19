/**
 * Paths search engines should not crawl. robots.txt rules are prefix matches,
 * so "/me" alone would also block every public story under "/memories/…":
 * the profile is matched exactly ("$" end anchor) or with a query string.
 * Private pages also send `noindex`, which is the authoritative signal.
 */
export const DISALLOWED_PATHS = ["/api/", "/me$", "/me?", "/me/", "/admin/", "/login", "/register", "/memories/*/edit"];
