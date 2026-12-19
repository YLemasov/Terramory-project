import type { Locale } from "@/i18n/config";

const LATVIAN_LETTERS = /[āēīūčģķļņšžĀĒĪŪČĢĶĻŅŠŽ]/g;
const CYRILLIC = /[\u{0400}-\u{04FF}]/gu;
const ENGLISH_WORDS = new Set(["the", "and", "was", "were", "with", "that", "this", "we", "i", "my", "of", "to", "in", "it", "on", "for", "at", "a", "is", "our", "you", "he", "she", "they", "had", "but", "not"]);

/**
 * A rough, offline guess of the language of a story, used only to decide
 * whether to offer the "Translate" button. Returns null when unsure (then
 * the button is shown; the translation service detects the language itself).
 */
export function guessLanguage(text: string): Locale | null {
  const letters = text.replace(/[^\p{L}]/gu, "").length;
  if (letters < 12) return null;
  const cyr = text.match(CYRILLIC)?.length ?? 0;
  if (cyr / letters > 0.5) return text.match(/[іїєўґ]/giu) ? null : "ru"; // Ukrainian/Belarusian letters → not Russian
  const lv = text.match(LATVIAN_LETTERS)?.length ?? 0;
  if (lv / letters > 0.015) return "lv";
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const english = words.filter((w) => ENGLISH_WORDS.has(w)).length;
  if (words.length >= 5 && english / words.length > 0.12) return "en";
  return null;
}
