import { LOCALE_INFO, type Locale } from "./config";
import type { PluralMessage } from "./define";
import type { Dictionary } from "./messages";
import { decodeMessage, isEncodedMessage } from "./msg";

type Params = Record<string, string | number>;

/** Dot paths of every message in the dictionary, e.g. "map.search.placeholder". */
export type MessageKey = Paths<Dictionary>;
type Paths<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends PluralMessage
      ? `${P}${K}`
      : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

export interface Translator {
  (key: MessageKey, params?: Params): string;
  /** Picks the plural form for `count` ("1 story", "2 stories"; Russian and Latvian have more forms). */
  plural(key: MessageKey, count: number, params?: Params): string;
  /** Translates a message produced by msg() (validation and API errors); other text is returned unchanged. */
  message(value: string): string;
  /** Same as t(), for keys built at runtime (e.g. `categories.${id}`). Unknown keys return the key. */
  dynamic(key: string, params?: Params): string;
  locale: Locale;
  /** BCP 47 tag for Intl APIs, e.g. "lv-LV". */
  intl: string;
  /** "14 July 2018" from "2018-07-14" or an ISO timestamp. */
  date(value: string): string;
  /** "14 Jul 2018". */
  shortDate(value: string): string;
  number(value: number): string;
}

function interpolate(text: string, params?: Params) {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (params[name] === undefined ? whole : String(params[name])));
}

function toDate(value: string) {
  return new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
}

export function createTranslator(locale: Locale, dictionary: Dictionary): Translator {
  const intl = LOCALE_INFO[locale].intl;
  const pluralRules = new Intl.PluralRules(intl);
  const numberFmt = new Intl.NumberFormat(intl);
  const dateFmt = new Intl.DateTimeFormat(intl, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const shortFmt = new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  const lookup = (key: string): unknown =>
    key.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), dictionary);

  const resolveParams = (params?: Params): Params | undefined => {
    if (!params) return params;
    const out: Params = {};
    for (const [k, v] of Object.entries(params)) out[k] = typeof v === "string" && isEncodedMessage(v) ? message(v) : v;
    return out;
  };

  function pluralOf(node: PluralMessage, count: number, params?: Params) {
    const form = (node as unknown as Record<string, string | undefined>)[pluralRules.select(count)] ?? node.other;
    return interpolate(form, { count: numberFmt.format(count), ...params });
  }

  function dynamic(key: string, params?: Params): string {
    const node = lookup(key);
    if (typeof node === "string") return interpolate(node, resolveParams(params));
    if (node && typeof node === "object" && "other" in node) {
      const count = Number(params?.count ?? 0);
      return pluralOf(node as PluralMessage, count, resolveParams(params));
    }
    if (process.env.NODE_ENV !== "production") console.warn(`[i18n] missing message "${key}" (${locale})`);
    return key;
  }

  function message(value: string): string {
    if (!isEncodedMessage(value)) return value;
    const { key, params } = decodeMessage(value);
    return dynamic(key, params);
  }

  const t = ((key: MessageKey, params?: Params) => dynamic(key, params)) as Translator;
  t.plural = (key, count, params) => {
    const node = lookup(key);
    if (node && typeof node === "object" && "other" in node) return pluralOf(node as PluralMessage, count, resolveParams(params));
    return dynamic(key, { count, ...params });
  };
  t.message = message;
  t.dynamic = dynamic;
  t.locale = locale;
  t.intl = intl;
  t.date = (value) => {
    const d = toDate(value);
    return Number.isNaN(d.getTime()) ? value : dateFmt.format(d);
  };
  t.shortDate = (value) => {
    const d = toDate(value);
    return Number.isNaN(d.getTime()) ? value : shortFmt.format(d);
  };
  t.number = (value) => numberFmt.format(value);
  return t;
}
