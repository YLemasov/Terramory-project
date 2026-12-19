import { afterEach, describe, expect, it } from "vitest";
import { guessLanguage } from "@/lib/language-guess";
import { __setTranslationFetch, getTranslationProvider, splitForTranslation, translateMemory } from "@/lib/server/translation";
import { makeMemory, makeUser } from "../support/factories";

function useProvider(provider: string, key = "") {
  process.env.TRANSLATION_PROVIDER = provider;
  process.env.DEEPL_API_KEY = key;
}

afterEach(() => {
  useProvider("none");
  __setTranslationFetch(undefined);
});

const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("story translation", () => {
  it("chooses DeepL with a key, MyMemory without one, and can be switched off", () => {
    useProvider("auto", "abc:fx");
    expect(getTranslationProvider()?.id).toBe("deepl");
    useProvider("auto", "");
    expect(getTranslationProvider()?.id).toBe("mymemory");
    useProvider("deepl", "");
    expect(getTranslationProvider()).toBeNull();
    useProvider("none", "abc:fx");
    expect(getTranslationProvider()).toBeNull();
  });

  it("sends the key only to DeepL's server, uses the free endpoint for :fx keys and caches the result", async () => {
    useProvider("auto", "secret-key:fx");
    const calls: { url: string; init?: RequestInit }[] = [];
    __setTranslationFetch((async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return jsonResponse({ translations: [{ text: "Bread", detected_source_language: "LV" }, { text: "We forgot the bread.", detected_source_language: "LV" }] });
    }) as typeof fetch);
    const owner = await makeUser();
    const m = await makeMemory(owner, { title: "Maize", description: "Mēs aizmirsām maizi." });

    const first = await translateMemory(m, "en");
    expect(first).toMatchObject({ title: "Bread", description: "We forgot the bread.", sourceLang: "lv", sameLanguage: false, cached: false });
    expect(first.provider.name).toBe("DeepL");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api-free.deepl.com/v2/translate");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("DeepL-Auth-Key secret-key:fx");
    expect(JSON.parse(String(calls[0].init?.body))).toMatchObject({ text: ["Maize", "Mēs aizmirsām maizi."], target_lang: "EN-GB" });

    // Second request: served from the database, no new call.
    const again = await translateMemory(m, "en");
    expect(again.cached).toBe(true);
    expect(calls).toHaveLength(1);

    // An edited story is translated again.
    const edited = await translateMemory({ ...m, description: "Mēs aizmirsām sieru." }, "en");
    expect(edited.cached).toBe(false);
    expect(calls).toHaveLength(2);
  });

  it("falls back to MyMemory, detects the language once and reports when no translation is needed", async () => {
    useProvider("auto", "");
    const urls: URL[] = [];
    __setTranslationFetch((async (url: string) => {
      const u = new URL(url);
      urls.push(u);
      const q = u.searchParams.get("q")!;
      return jsonResponse({ responseStatus: 200, responseData: { translatedText: "[ru] " + q, detectedLanguage: "en-GB" } });
    }) as typeof fetch);
    const owner = await makeUser();
    const m = await makeMemory(owner, { title: "Snow", description: "The tram stopped in the snow. We walked home." });

    const ru = await translateMemory(m, "ru");
    expect(ru).toMatchObject({ sourceLang: "en", sameLanguage: false, title: "[ru] Snow" });
    expect(urls[0].searchParams.get("langpair")).toBe("Autodetect|ru");
    expect(urls.at(-1)!.searchParams.get("langpair")).toBe("en|ru");

    const en = await translateMemory(m, "en");
    expect(en).toMatchObject({ sameLanguage: true, description: m.description });
  });

  it("maps quota and network failures to clear errors", async () => {
    useProvider("auto", "k:fx");
    __setTranslationFetch((async () => jsonResponse({ message: "Quota exceeded" }, 456)) as typeof fetch);
    const owner = await makeUser();
    const m = await makeMemory(owner, { title: "Quota", description: "Quota test story text." });
    await expect(translateMemory(m, "lv")).rejects.toMatchObject({ status: 503, code: "TRANSLATION_QUOTA" });
    __setTranslationFetch((async () => {
      throw new Error("offline");
    }) as typeof fetch);
    await expect(translateMemory(m, "lv")).rejects.toMatchObject({ status: 503, code: "TRANSLATION_UNAVAILABLE" });
    useProvider("none");
    await expect(translateMemory(m, "lv")).rejects.toMatchObject({ code: "TRANSLATION_OFF" });
  });

  it("splits long stories into pieces MyMemory accepts, without losing text", () => {
    const story = "Šī ir pirmā teikuma daļa ar garumzīmēm. ".repeat(40) + "x".repeat(1200);
    const chunks = splitForTranslation(story, 450);
    for (const c of chunks) expect(new TextEncoder().encode(c).length).toBeLessThanOrEqual(450);
    expect(chunks.join(" ").replace(/\s+/g, "")).toBe(story.replace(/\s+/g, ""));
  });

  it("guesses the language only to hide the button for stories already in the reader's language", () => {
    expect(guessLanguage("Мы забыли хлеб, но у нас было три сорта сыра.")).toBe("ru");
    expect(guessLanguage("Mēs aizmirsām maizi, bet mums bija trīs veidu siers.")).toBe("lv");
    expect(guessLanguage("We forgot the bread but had three kinds of cheese.")).toBe("en");
    expect(guessLanguage("Wir haben das Brot vergessen, aber drei Sorten Käse gehabt.")).toBeNull();
    expect(guessLanguage("Hi")).toBeNull();
  });
});
