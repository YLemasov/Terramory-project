import type { Locale } from "../config";
import { common } from "./common";
import { nav } from "./nav";
import { catalog } from "./catalog";
import { validation } from "./validation";
import { errors } from "./errors";
import { account } from "./account";
import { map } from "./map";
import { memory } from "./memory";
import { auth } from "./auth";
import { pages } from "./pages";
import { profile } from "./profile";
import { admin } from "./admin";

/** Every namespace. Each one lives in its own file with all languages side by side. */
const namespaces = { common, nav, catalog, validation, errors, account, map, memory, auth, pages, profile, admin };

type Namespaces = typeof namespaces;
export type Dictionary = { [K in keyof Namespaces]: Namespaces[K]["en"] };

const cache = new Map<Locale, Dictionary>();

/** All messages of one language. */
export function getDictionary(locale: Locale): Dictionary {
  let dict = cache.get(locale);
  if (!dict) {
    dict = Object.fromEntries(Object.entries(namespaces).map(([name, value]) => [name, value[locale]])) as Dictionary;
    cache.set(locale, dict);
  }
  return dict;
}
