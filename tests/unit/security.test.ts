import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { hashPassword, verifyPassword } from "@/lib/server/password";
import { checkRateLimit } from "@/lib/server/rate-limit";
import { hashToken } from "@/lib/server/auth";

describe("password hashing", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashPassword("correct horse battery");
    const b = await hashPassword("correct horse battery");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery", a)).toBe(true);
    expect(await verifyPassword("wrong", a)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("session tokens", () => {
  it("are stored hashed (sha-256)", () => {
    expect(hashToken("abc")).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken("abc")).not.toBe("abc");
  });
});

describe("rate limiter", () => {
  it("blocks after the limit within a window and resets later", () => {
    const key = `t-${Math.random()}`;
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(checkRateLimit(key, 3, 1000, now).allowed).toBe(true);
    expect(checkRateLimit(key, 3, 1000, now).allowed).toBe(false);
    expect(checkRateLimit(key, 3, 1000, now + 1001).allowed).toBe(true);
  });
});

describe("CSRF proxy", () => {
  const req = (method: string, headers: Record<string, string>) =>
    new NextRequest("http://localhost:3000/api/memories", { method, headers: { host: "localhost:3000", ...headers } });

  it("allows safe methods", () => {
    expect(proxy(req("GET", { origin: "https://evil.example" })).status).toBe(200);
  });
  it("rejects cross-origin writes", () => {
    expect(proxy(req("POST", { origin: "https://evil.example" })).status).toBe(403);
    expect(proxy(req("DELETE", { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
  it("allows same-origin writes", () => {
    expect(proxy(req("POST", { origin: "http://localhost:3000", "sec-fetch-site": "same-origin" })).status).toBe(200);
  });
});
