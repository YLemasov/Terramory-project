/**
 * Interface languages. English is always the default: a visitor sees English
 * until they pick another language with the switcher in the header.
 * To add a language: add its code here, add LOCALE_INFO, and add the
 * translations to every file in src/i18n/messages (TypeScript lists what is missing).
 */
export const LOCALES = ["en", "lv", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Readable by the browser on purpose: it holds only the language code. */
export const LOCALE_COOKIE = "terramory_locale";

export const LOCALE_INFO: Record<Locale, { name: string; short: string; intl: string }> = {
  en: { name: "English", short: "EN", intl: "en-GB" },
  lv: { name: "Latviešu", short: "LV", intl: "lv-LV" },
  ru: { name: "Русский", short: "RU", intl: "ru-RU" },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function parseLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
