/**
 * Dates, numbers and plurals depend on the language: use the translator
 * (t.date, t.shortDate, t.number, t.plural) from useT() or getT().
 */

/** "Riga, Latvia"; `fallback` is shown when the memory has no address (pass t("common.somewhereOnEarth")). */
export function placeLabel(m: { city: string | null; country: string | null; address: string | null }, fallback: string) {
  if (m.city && m.country) return `${m.city}, ${m.country}`;
  return m.city ?? m.country ?? m.address ?? fallback;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
