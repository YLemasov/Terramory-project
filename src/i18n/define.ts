import type { Locale } from "./config";

/** A message that depends on a number. Keys are Intl.PluralRules categories; "{count}" is replaced by the number. */
export interface PluralMessage {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

/** The same tree as the English messages, with every leaf required. */
export type MessageShape<T> = {
  [K in keyof T]: T[K] extends string ? string : T[K] extends PluralMessage ? PluralMessage : MessageShape<T[K]>;
};

/**
 * Declares one namespace of messages in every language. English is the source;
 * TypeScript reports any key missing from another language.
 */
export function defineMessages<const T extends object>(en: T, others: Record<Exclude<Locale, "en">, MessageShape<T>>) {
  return { en: en as MessageShape<T>, ...others } as Record<Locale, MessageShape<T>>;
}
