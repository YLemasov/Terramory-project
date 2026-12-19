import { describe, expect, it } from "vitest";
import { msg } from "@/i18n/msg";
import { translatorFor } from "@/i18n/server";
import { cleanText, listQuerySchema, memoryCreateSchema, memoryUpdateSchema, registerSchema } from "@/lib/validation";

const valid = {
  title: "  Hello  ",
  description: "Story",
  latitude: 10,
  longitude: 20,
  category: "TRAVEL",
  eventDate: "2020-01-01",
};

describe("memoryCreateSchema", () => {
  it("accepts valid input, trims text and applies private-by-default", () => {
    const r = memoryCreateSchema.parse(valid);
    expect(r.title).toBe("Hello");
    expect(r.visibility).toBe("PRIVATE");
    expect(r.locationPrecision).toBe("EXACT");
  });

  it("rejects out-of-range coordinates with a helpful message", () => {
    const r = memoryCreateSchema.safeParse({ ...valid, latitude: 91 });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toBe(msg("validation.latitudeRange"));
    expect(translatorFor("en").message(r.error!.issues[0].message)).toMatch(/between -90 and 90/);
  });

  it("rejects future dates, impossible dates and unknown categories", () => {
    expect(memoryCreateSchema.safeParse({ ...valid, eventDate: "2999-01-01" }).success).toBe(false);
    expect(memoryCreateSchema.safeParse({ ...valid, eventDate: "2021-02-30" }).success).toBe(false);
    expect(memoryCreateSchema.safeParse({ ...valid, category: "NOPE" }).success).toBe(false);
  });

  it("rejects empty or whitespace-only titles and over-long text", () => {
    expect(memoryCreateSchema.safeParse({ ...valid, title: "   " }).success).toBe(false);
    expect(memoryCreateSchema.safeParse({ ...valid, description: "x".repeat(5001) }).success).toBe(false);
  });

  it("strips control characters", () => {
    expect(cleanText("a\u0000b\u0007c\n d ")).toBe("abc\n d");
  });
});

describe("memoryUpdateSchema", () => {
  it("requires latitude and longitude together", () => {
    expect(memoryUpdateSchema.safeParse({ latitude: 1 }).success).toBe(false);
    expect(memoryUpdateSchema.safeParse({ latitude: 1, longitude: 2 }).success).toBe(true);
    expect(memoryUpdateSchema.safeParse({ title: "x" }).success).toBe(true);
  });
});

describe("registerSchema", () => {
  it("normalises username and email", () => {
    const r = registerSchema.parse({ username: "Alice_1", displayName: "Alice", email: " ALICE@Example.com ", password: "password123" });
    expect(r.username).toBe("alice_1");
    expect(r.email).toBe("alice@example.com");
  });
  it("rejects short passwords and invalid usernames", () => {
    expect(registerSchema.safeParse({ username: "a b", displayName: "A", email: "a@b.co", password: "password123" }).success).toBe(false);
    expect(registerSchema.safeParse({ username: "abc", displayName: "A", email: "a@b.co", password: "short" }).success).toBe(false);
  });
});

describe("listQuerySchema", () => {
  it("parses CSV categories and ids, with defaults", () => {
    const q = listQuerySchema.parse({ categories: "FUNNY,TRAVEL", ids: "cmxabc1234567,cmxdef1234567" });
    expect(q.categories).toEqual(["FUNNY", "TRAVEL"]);
    expect(q.ids).toHaveLength(2);
    expect(q.mode).toBe("explore");
    expect(q.page).toBe(1);
  });
  it("rejects injection-looking ids", () => {
    expect(listQuerySchema.safeParse({ ids: "1 OR 1=1" }).success).toBe(false);
  });
});
