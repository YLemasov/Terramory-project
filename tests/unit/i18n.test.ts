import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import type { Dictionary } from "@/i18n/messages";
import { getDictionary } from "@/i18n/messages";
import { msg } from "@/i18n/msg";
import { translatorFor } from "@/i18n/server";
import { createTranslator } from "@/i18n/translator";
import { ApiError, errorResponse, notFound } from "@/lib/server/http";
import { passwordChangeSchema } from "@/lib/validation";

/** A tiny dictionary so the plural tests do not depend on real UI texts. */
const plurals = {
  en: { t: { stories: { one: "{count} story", other: "{count} stories" } } },
  lv: { t: { stories: { zero: "{count} stāstu", one: "{count} stāsts", other: "{count} stāsti" } } },
  ru: { t: { stories: { one: "{count} история", few: "{count} истории", many: "{count} историй", other: "{count} истории" } } },
};
const fake = (locale: keyof typeof plurals) => createTranslator(locale, plurals[locale] as unknown as Dictionary);

describe("plural forms", () => {
  it("English: one / other", () => {
    const t = fake("en");
    expect(t.dynamic("t.stories", { count: 1 })).toBe("1 story");
    expect(t.dynamic("t.stories", { count: 0 })).toBe("0 stories");
    expect(t.dynamic("t.stories", { count: 5 })).toBe("5 stories");
  });

  it("Russian: 1, 2, 5, 21", () => {
    const t = fake("ru");
    expect(t.dynamic("t.stories", { count: 1 })).toBe("1 история");
    expect(t.dynamic("t.stories", { count: 2 })).toBe("2 истории");
    expect(t.dynamic("t.stories", { count: 5 })).toBe("5 историй");
    expect(t.dynamic("t.stories", { count: 21 })).toBe("21 история");
  });

  it("Latvian: 0, 1, 2, 21", () => {
    const t = fake("lv");
    expect(t.dynamic("t.stories", { count: 0 })).toBe("0 stāstu");
    expect(t.dynamic("t.stories", { count: 1 })).toBe("1 stāsts");
    expect(t.dynamic("t.stories", { count: 2 })).toBe("2 stāsti");
    expect(t.dynamic("t.stories", { count: 21 })).toBe("21 stāsts");
  });
});

describe("t.message", () => {
  it("decodes msg() strings with a nested, translated label", () => {
    const encoded = msg("validation.required", { label: msg("validation.fields.title") });
    expect(translatorFor("en").message(encoded)).toBe("Title is required");
    expect(translatorFor("lv").message(encoded)).toBe("Lauks «Nosaukums» ir obligāts");
    expect(translatorFor("ru").message(encoded)).toBe("Поле «Название» обязательно");
  });

  it("leaves ordinary text unchanged", () => {
    expect(translatorFor("ru").message("plain text")).toBe("plain text");
  });

  it("translates the thing in a not-found error", () => {
    expect(translatorFor("en").message(notFound("photo").message)).toBe("Photo not found");
  });
});

/** Collects "path" → value for every message; plural messages count as one leaf. */
function leaves(node: unknown, prefix = "", out = new Map<string, unknown>()) {
  if (typeof node === "string" || (node && typeof node === "object" && "other" in node)) {
    out.set(prefix, node);
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) leaves(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}

describe("dictionaries", () => {
  const en = leaves(getDictionary("en"));

  it.each(LOCALES.filter((l) => l !== "en"))("%s has exactly the English keys", (locale) => {
    const other = leaves(getDictionary(locale));
    expect([...other.keys()].sort()).toEqual([...en.keys()].sort());
  });

  it.each([...LOCALES])("%s has no empty messages", (locale) => {
    for (const [key, value] of leaves(getDictionary(locale))) {
      const texts = typeof value === "string" ? [value] : Object.values(value as Record<string, string>);
      expect(texts.length, key).toBeGreaterThan(0);
      for (const text of texts) expect(text.trim(), key).not.toBe("");
      if (typeof value !== "string") expect((value as { other?: string }).other, key).toBeTruthy();
    }
  });
});

describe("errorResponse", () => {
  it("translates a ZodError into Russian", async () => {
    const parsed = passwordChangeSchema.safeParse({ currentPassword: "old-password", newPassword: "new-password", confirmPassword: "other" });
    expect(parsed.success).toBe(false);
    const res = errorResponse(parsed.error as z.ZodError, "ru");
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.fields.confirmPassword).toBe("Пароли не совпадают");
    expect(body.error.message).toBe("Пароли не совпадают");
  });

  it("translates ApiError messages and field errors, English by default", async () => {
    const err = new ApiError(409, "USERNAME_TAKEN", msg("errors.usernameTaken"), { username: msg("errors.usernameTaken") });
    expect((await errorResponse(err).json()).error.message).toBe("This username is taken");
    const lv = await errorResponse(err, "lv").json();
    expect(lv.error).toMatchObject({ message: "Šis lietotājvārds jau ir aizņemts", fields: { username: "Šis lietotājvārds jau ir aizņemts" } });
  });
});
