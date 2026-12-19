import "server-only";
import { createHash } from "node:crypto";
import type { Locale } from "@/i18n/config";
import { msg } from "@/i18n/msg";
import { prisma } from "./db";
import { ApiError } from "./http";

/**
 * Machine translation of stories ("Translate" button), called only from the
 * server so the API key never reaches the browser.
 *
 *  - DeepL (https://developers.deepl.com) — used when DEEPL_API_KEY is set.
 *    The free plan (key ending in ":fx") allows 500,000 characters a month.
 *  - MyMemory (https://mymemory.translated.net) — public and keyless, used as
 *    the fallback so the button works on a fresh checkout without any account.
 *    Anonymous use is limited to about 5,000 characters a day per IP address.
 *
 * TRANSLATION_PROVIDER can force a choice: "auto" (default), "deepl",
 * "mymemory" or "none". Results are stored in MemoryTranslation and reused
 * until the story is edited, so each text is translated once per language.
 */

export type TranslationProviderId = "deepl" | "mymemory";
export interface TranslationProviderInfo {
  id: TranslationProviderId;
  name: string;
  url: string;
}

const PROVIDERS: Record<TranslationProviderId, TranslationProviderInfo> = {
  deepl: { id: "deepl", name: "DeepL", url: "https://www.deepl.com/translator" },
  mymemory: { id: "mymemory", name: "MyMemory", url: "https://mymemory.translated.net/" },
};

const TIMEOUT_MS = 15_000;
/** MyMemory accepts at most 500 bytes per request. */
const MYMEMORY_CHUNK_BYTES = 450;
const USER_AGENT = "Terramory/0.1 (university course project)";

type FetchLike = typeof fetch;
const g = globalThis as unknown as { __translateFetch?: FetchLike };

/** Allows tests to inject a fake fetch. */
export function __setTranslationFetch(fn: FetchLike | undefined) {
  g.__translateFetch = fn;
}

function deeplKey() {
  return process.env.DEEPL_API_KEY?.trim() || null;
}

export function getTranslationProvider(): TranslationProviderInfo | null {
  const choice = (process.env.TRANSLATION_PROVIDER ?? "auto").trim().toLowerCase();
  if (choice === "none" || choice === "off") return null;
  if (choice === "mymemory") return PROVIDERS.mymemory;
  if (choice === "deepl") return deeplKey() ? PROVIDERS.deepl : null;
  return deeplKey() ? PROVIDERS.deepl : PROVIDERS.mymemory;
}

export interface TranslatedText {
  title: string;
  description: string;
  /** Detected language of the original (lower-case ISO 639-1), when the service reports it. */
  sourceLang: string | null;
}

async function request(url: string, init: RequestInit) {
  const doFetch = g.__translateFetch ?? fetch;
  let res: Response;
  try {
    res = await doFetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": USER_AGENT, ...init.headers } });
  } catch (err) {
    console.error("[translation] request failed", (err as Error).message);
    throw new ApiError(503, "TRANSLATION_UNAVAILABLE", msg("errors.translationUnavailable"));
  }
  if (res.status === 456 || res.status === 429) {
    throw new ApiError(503, "TRANSLATION_QUOTA", msg("errors.translationQuota"));
  }
  if (res.status === 401 || res.status === 403) {
    console.error("[translation] the translation service rejected the API key");
    throw new ApiError(503, "TRANSLATION_UNAVAILABLE", msg("errors.translationUnavailable"));
  }
  if (!res.ok) {
    console.error("[translation] unexpected status", res.status);
    throw new ApiError(502, "TRANSLATION_FAILED", msg("errors.translationFailed"));
  }
  try {
    return (await res.json()) as unknown;
  } catch {
    throw new ApiError(502, "TRANSLATION_FAILED", msg("errors.translationFailed"));
  }
}

// ------------------------------------------------------------------- DeepL

const DEEPL_TARGET: Record<Locale, string> = { en: "EN-GB", lv: "LV", ru: "RU" };

async function translateWithDeepl(texts: [string, string], target: Locale): Promise<TranslatedText> {
  const key = deeplKey()!;
  const base = key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
  const body = (await request(base + "/v2/translate", {
    method: "POST",
    headers: { Authorization: "DeepL-Auth-Key " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ text: texts, target_lang: DEEPL_TARGET[target], preserve_formatting: true }),
  })) as { translations?: { text?: unknown; detected_source_language?: unknown }[] };
  const out = body.translations;
  if (!Array.isArray(out) || out.length !== 2 || out.some((t) => typeof t?.text !== "string")) {
    throw new ApiError(502, "TRANSLATION_FAILED", msg("errors.translationFailed"));
  }
  // The title is short and less reliable for detection; trust the story's language.
  const detected = out[1].detected_source_language ?? out[0].detected_source_language;
  return {
    title: out[0].text as string,
    description: out[1].text as string,
    sourceLang: typeof detected === "string" ? detected.toLowerCase().slice(0, 2) : null,
  };
}

// ---------------------------------------------------------------- MyMemory

const utf8Bytes = (s: string) => new TextEncoder().encode(s).length;

/** Splits text into pieces of at most maxBytes UTF-8 bytes, preferring sentence and word boundaries. */
export function splitForTranslation(text: string, maxBytes = MYMEMORY_CHUNK_BYTES): string[] {
  const sentences = text.split(/(?<=[.!?…\n])\s+/u).filter((p) => p.length > 0);
  const chunks: string[] = [];
  let current = "";
  const flush = () => {
    if (current) chunks.push(current);
    current = "";
  };
  const addWordwise = (sentence: string) => {
    for (const word of sentence.split(/(?<=\s)/u)) {
      if (utf8Bytes(current + word) <= maxBytes) {
        current += word;
        continue;
      }
      flush();
      let w = word;
      while (utf8Bytes(w) > maxBytes) {
        let cut = w.length;
        while (utf8Bytes(w.slice(0, cut)) > maxBytes) cut = Math.floor(cut * 0.8);
        chunks.push(w.slice(0, cut));
        w = w.slice(cut);
      }
      current = w;
    }
  };
  for (const sentence of sentences) {
    const joined = current ? current + " " + sentence : sentence;
    if (utf8Bytes(joined) <= maxBytes) current = joined;
    else {
      flush();
      if (utf8Bytes(sentence) <= maxBytes) current = sentence;
      else addWordwise(sentence);
    }
  }
  flush();
  return chunks.map((c) => c.trim()).filter(Boolean);
}

async function myMemoryChunk(text: string, source: string, target: Locale) {
  const params = new URLSearchParams({ q: text, langpair: source + "|" + target });
  const email = process.env.MYMEMORY_EMAIL?.trim();
  if (email) params.set("de", email); // raises the free daily limit to 50,000 characters
  const body = (await request("https://api.mymemory.translated.net/get?" + params.toString(), { method: "GET" })) as {
    responseStatus?: unknown;
    quotaFinished?: unknown;
    responseData?: { translatedText?: unknown; detectedLanguage?: unknown };
  };
  if (body.quotaFinished === true || Number(body.responseStatus) === 429) {
    throw new ApiError(503, "TRANSLATION_QUOTA", msg("errors.translationQuota"));
  }
  const translated = body.responseData?.translatedText;
  if (Number(body.responseStatus) !== 200 || typeof translated !== "string") {
    throw new ApiError(502, "TRANSLATION_FAILED", msg("errors.translationFailed"));
  }
  const detected = body.responseData?.detectedLanguage;
  return { text: translated, detected: typeof detected === "string" ? detected.toLowerCase().slice(0, 2) : null };
}

async function translateWithMyMemory(texts: [string, string], target: Locale): Promise<TranslatedText> {
  // Detect the language on the first piece of the story, then translate everything from it.
  const storyChunks = splitForTranslation(texts[1]);
  const first = await myMemoryChunk(storyChunks[0] ?? texts[1], "Autodetect", target);
  if (first.detected === target) {
    return { title: texts[0], description: texts[1], sourceLang: target };
  }
  const source = first.detected ?? "Autodetect";
  const rest: string[] = [];
  for (const chunk of storyChunks.slice(1)) rest.push((await myMemoryChunk(chunk, source, target)).text);
  const title = (await myMemoryChunk(texts[0], source, target)).text;
  return { title, description: [first.text, ...rest].join(" "), sourceLang: first.detected };
}

// ----------------------------------------------------------------- Public API

function hashSource(title: string, description: string) {
  return createHash("sha256").update(JSON.stringify([title, description])).digest("hex");
}

export interface MemoryTranslationResult extends TranslatedText {
  targetLang: Locale;
  /** True when the story is already written in the target language. */
  sameLanguage: boolean;
  provider: { name: string; url: string };
  cached: boolean;
}

/**
 * Translates a memory the viewer is allowed to see into target, using the
 * stored translation when the text has not changed since.
 */
export async function translateMemory(memory: { id: string; title: string; description: string }, target: Locale): Promise<MemoryTranslationResult> {
  const sourceHash = hashSource(memory.title, memory.description);
  const where = { memoryId_targetLang: { memoryId: memory.id, targetLang: target } };
  const stored = await prisma.memoryTranslation.findUnique({ where });
  if (stored && stored.sourceHash === sourceHash) {
    const info = PROVIDERS[stored.provider as TranslationProviderId] ?? PROVIDERS.mymemory;
    return {
      title: stored.title,
      description: stored.description,
      sourceLang: stored.sourceLang,
      targetLang: target,
      sameLanguage: stored.sourceLang === target,
      provider: { name: info.name, url: info.url },
      cached: true,
    };
  }

  const provider = getTranslationProvider();
  if (!provider) throw new ApiError(503, "TRANSLATION_OFF", msg("errors.translationOff"));
  const texts: [string, string] = [memory.title, memory.description];
  const result = provider.id === "deepl" ? await translateWithDeepl(texts, target) : await translateWithMyMemory(texts, target);

  const data = { sourceHash, sourceLang: result.sourceLang, title: result.title, description: result.description, provider: provider.id };
  await prisma.memoryTranslation.upsert({ where, create: { memoryId: memory.id, targetLang: target, ...data }, update: data });
  return {
    ...result,
    targetLang: target,
    sameLanguage: result.sourceLang === target,
    provider: { name: provider.name, url: provider.url },
    cached: false,
  };
}
