/**
 * Language-neutral messages for code that runs before the language is known
 * (Zod schemas, server errors). `msg("validation.required", { label: msg("fields.title") })`
 * produces a string such as `@validation.required|{"label":"@fields.title"}`, which
 * the translator turns into text in the user's language (see translateMessage).
 */
export function msg(key: string, params?: Record<string, string | number>) {
  return params ? `@${key}|${JSON.stringify(params)}` : `@${key}`;
}

export function isEncodedMessage(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("@") && /^@[a-zA-Z][\w.]*(\||$)/.test(value);
}

export function decodeMessage(value: string): { key: string; params?: Record<string, string | number> } {
  const bar = value.indexOf("|");
  if (bar === -1) return { key: value.slice(1) };
  try {
    return { key: value.slice(1, bar), params: JSON.parse(value.slice(bar + 1)) };
  } catch {
    return { key: value.slice(1, bar) };
  }
}
