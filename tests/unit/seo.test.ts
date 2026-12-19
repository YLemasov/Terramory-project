import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import { DISALLOWED_PATHS } from "@/lib/seo";

/** Minimal RFC 9309 matcher: prefix match, "*" wildcard and "$" end anchor. */
function blocked(path: string) {
  return DISALLOWED_PATHS.some((rule) => {
    const anchored = rule.endsWith("$");
    const body = (anchored ? rule.slice(0, -1) : rule)
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
  });
}

describe("robots.txt", () => {
  it("lets crawlers index public pages and story pages", () => {
    for (const path of ["/", "/explore", "/explore?category=TRAVEL", "/about", "/memories/cmabc123def456"]) {
      expect(blocked(path), path).toBe(false);
    }
  });

  it("keeps private and utility pages out", () => {
    for (const path of ["/me", "/me?tab=private", "/admin/reports", "/login", "/register", "/memories/cmabc123def456/edit", "/api/memories"]) {
      expect(blocked(path), path).toBe(true);
    }
  });

  it("points crawlers to the sitemap", () => {
    expect(String(robots().sitemap)).toMatch(/\/sitemap\.xml$/);
  });
});
