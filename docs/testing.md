# Testing and verification

## How to run (Windows PowerShell)

```powershell
npm test                          # Vitest: unit + integration (creates a fresh data\test.db)
npm run setup                     # once: migrate + seed the dev database
npx playwright install chromium   # once: the browser used by the e2e tests
npm run test:e2e                  # Playwright, against http://localhost:3000
npm run lint
npm run typecheck
npm run build
```

`npm run test:e2e` reuses a server that is already running on port 3000 (for example `npm run build` then `npm start` in a second window), or starts `npm run dev` itself. Sign-in is rate limited (10 attempts per 15 minutes per IP in production mode), so running the whole e2e suite several times in a row against the same production server can hit the limit: restart the server to reset it.

Vitest never calls the network: geocoding and translation are switched off in its environment, and the tests for them inject a fake `fetch`.

**Latest run: 19 December 2026**, against the code in this repository. The Lighthouse measurements and the first table of manual API checks below are older (18 December 2026, before the interface languages, account settings and story translation were added) and are marked as such.

## Automated tests

### Unit tests (`tests/unit`)
| File | Covers |
|---|---|
| `geo.test.ts` | Approximate-location snapping (distance bound, determinism, poles and antimeridian), bbox parsing and normalisation |
| `validation.test.ts` | Memory create and update schemas (ranges, impossible and future dates, enums, trimming, control characters), registration normalisation, list query parsing, rejection of injection-style ids |
| `security.test.ts` | scrypt hashing and verification, session token hashing, the rate limiter window, CSRF proxy (cross-origin writes blocked, same-origin allowed) |
| `seo.test.ts` | `robots.txt` rules: public pages and story pages are crawlable; profile, admin, auth, edit and API paths are blocked; the sitemap is announced |
| `i18n.test.ts` | Plural forms in English, Russian (1, 2, 5, 21) and Latvian (0, 1, 2, 21); decoding of language-neutral validation and API messages with nested, translated labels; Latvian and Russian have exactly the English keys and no empty messages; `errorResponse` translates a Zod error into Russian and an API error with field errors into Latvian, with English as the default |

### Integration tests (`tests/integration`, real SQLite test database)
| File | Covers |
|---|---|
| `memories.test.ts` | **Privacy**: private memories are never returned to others (by id, list, map points or anonymously); approximate memories hide exact coordinates and address; hidden memories leave public views. **Ownership**: only the author edits or deletes, and others get 403/404. Publishing sets `publishedAt` and precision changes recompute the public point. **Reactions**: one per user, change and remove, `reactionCount` stays in sync, no reactions on private memories, popularity sort. **Bookmarks and reports**: idempotent saves, bookmarks vanish when a story becomes private, one report per user, no self-reports, hide and restore. **Map**: points and unique authors per bbox including across the antimeridian, category and date filters. **Random story** is always public. **Personal statistics** |
| `photos.test.ts` | GPS EXIF is **removed** and images become WebP; a fake "JPEG" is rejected; only the author can add or delete photos; private photos are not served to others; the photo-count limit holds |
| `geocoding.test.ts` | Provider choice (Geoapify with a key, keyless Photon otherwise, or switched off); a clear 503 when switched off; Geoapify results are normalised, the key stays on the server and the proximity bias is sent; Photon GeoJSON is normalised (houses, places, cities) and sent with a `User-Agent`; 429, 401, network errors and 5xx map to clear codes for both providers; caching, separately per language; the interface language is sent to each provider; empty results; nameless or far-away answers are ignored |
| `translation.test.ts` | Provider choice (DeepL with a key, keyless MyMemory otherwise, or switched off); the DeepL key is sent only to DeepL's free endpoint; translations are stored and reused, and an edited story is translated again; MyMemory detects the language once and reports when no translation is needed; quota and network errors map to clear codes; long stories are split into pieces MyMemory accepts without losing text; the offline language guess that hides the button |

| File | Tests |
|---|---|
| unit: `geo` 8, `validation` 10, `security` 6, `seo` 3, `i18n` 13 | 40 |
| integration: `memories` 16, `photos` 4, `geocoding` 9, `translation` 6 | 35 |

**Result (19 Dec 2026): 9 files, 75 tests, all passing.**

### End-to-end tests (Playwright + Chromium)

`tests/e2e/app.spec.ts`, user scenarios:
1. The map loads with demo stories and area statistics (light theme).
2. The map in the dark theme.
3. Random story opens the story panel with reactions.
4. The `/explore` list and an SSR story page with Open Graph metadata.
5. **Register → create a private memory with a photo (with GPS EXIF) → the map switches to "My memories" → publish.**
6. Another user **reacts** and **saves** the story; an anonymous API client cannot see a private demo story.
7. A slow reaction response does not undo a later "Save" (regression test for a state race found during this audit: it fails without the fix).
8. Clicking the map drops a pin and opens the form at those coordinates.
9. The author **edits** and **deletes** the memory; the API then returns 404.
10. Another user gets **404** on someone else's edit page.
11. The profile shows statistics, the timeline and the statistics tab.
12. The mobile viewport uses the top bar and the bottom sheet.

`tests/e2e/i18n-account.spec.ts`, languages and account:
13. **English is the default**; the flag menu switches to Latvian and Russian (`<html lang>`, navigation, page title), the choice survives a reload, the map page has its own switcher; axe finds no violations in Latvian and Russian.
14. The **Back** button on the sign-in page returns to the previous page of the site.
15. The Back button goes to the map when the sign-in page was opened directly.
16. **API errors come back in the chosen language** (a failed Russian sign-in shows a Russian message).
17. **Change username and password** in the profile settings: a taken username is refused, a new one is saved; a wrong current password and two different new passwords are refused; after the change the old password no longer works and the new one does.
18. A **password change signs out other sessions** while the current session stays signed in.

`tests/e2e/quality.spec.ts`, quality gates:
19. **Accessibility, light theme**: axe-core with the WCAG 2.0/2.1 A and AA rules on `/`, `/explore`, `/about`, `/login`, `/register`, a story page, the 404 page, `/me` (timeline, private, statistics, settings), the edit page, the map with five different random stories open, and the create form.
20. **Accessibility, dark theme**: the same pages.
21. **Responsive layout**: no horizontal scrolling on any of those pages (plus "My memories") at 360 × 740 (phone), 768 × 1024 (tablet) and 1440 × 900 (desktop).

**Result (19 Dec 2026): 21 tests, all passing against the production build (`next build` + `next start`).** Each spec file was run against a freshly started server, because production mode limits sign-in attempts per IP. Screenshots taken during the run are saved in `docs/screenshots/`.

Issues these tests found and that were fixed: light-theme accent text at 4.4:1 contrast (now 4.75:1), an `aria-hidden` region containing a link on the sign-in pages, a profile link whose accessible name did not include its visible text, an ARIA attribute on the draft pin without a role, the reaction/bookmark state race, a language button whose accessible name did not include its visible text, the page header overflowing a 360 px screen after the language switcher was added, and the Back button ignoring in-site navigation (client-side navigation does not update `document.referrer`).

## Clean-install check

**19 Dec 2026, without any API keys.** A fresh clone was installed exactly as the README describes (`npm install`, `Copy-Item .env.example .env`, `npm run setup`, `npm run dev`) and used in a browser: the map with the demo stories, address search through Photon, sign-in, switching to Latvian, the profile settings and story translation through MyMemory all worked, with no errors in the browser console. That check ran on the code just before the sign-in Back button was added.

**19 Dec 2026, final repository.** This repository was cloned into an empty folder and installed with `npm install` and `npm run setup`; `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm audit` and the 21 Playwright tests then passed in that copy (with the developer's `.env`).

**18 Dec 2026.** A fresh clone was installed and run in **Windows PowerShell 5.1** (`npm install`, `Copy-Item .env.example .env`, `npm run setup`, `npm run build`, `npm start`), followed by `npm test`, `npm run lint`, `npm run typecheck` and `npm run test:e2e`. Everything passed. This check found one real problem, which is now fixed: `better-sqlite3` 13 has no prebuilt-binary download step, so npm compiled it from source, which fails on a PC without Visual Studio C++ tools. The project now uses `better-sqlite3` 12, which downloads a prebuilt binary, and `package.json` declares the required Node.js version (`>=22.12`).

## Manual API verification

### 19 December 2026: languages, account settings and translation

Run with `curl` against the production server of the final code:

| Check | Expected | Result |
|---|---|---|
| `<html lang>` without / with the `terramory_locale=ru` cookie | `en` / `ru` | ✅ |
| Failed sign-in with the Russian language cookie | 401, message in Russian | ✅ |
| `PATCH /api/me` with a username that is already taken | 409 `USERNAME_TAKEN` with a field error | ✅ |
| `POST /api/me/password` with a wrong current password | 400 `WRONG_PASSWORD` | ✅ |
| `POST /api/me/password` with two different new passwords | 400 `VALIDATION_ERROR` on `confirmPassword` | ✅ |
| `POST /api/me/password` with a foreign `Origin` | 403 `CSRF_REJECTED` | ✅ |
| Translate a public English story into Latvian (DeepL key in `.env`) | 200, Latvian title and text, `sourceLang: "en"` | ✅ |
| The same translation again | served from the database (`cached: true`) | ✅ |
| Translate an English story into English | `sameLanguage: true` | ✅ |
| Translate another user's private story anonymously / as its author | 404 / 200 | ✅ |
| `?to=de` (unsupported language) | 400 `VALIDATION_ERROR` | ✅ |
| Security headers on pages | CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` | ✅ |
| `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, `/opengraph-image`; `/me` without a session | 200; 307 to `/login` | ✅ |
| The Geoapify and DeepL keys | absent from `.next/static` (browser JavaScript), the page HTML and the server log | ✅ |

### 18 December 2026: core features

These checks were run with `curl` against the production server of the code at that time:

| Check | Expected | Result |
|---|---|---|
| Register twice with the same email/username | 409 with per-field messages | ✅ |
| Login with a wrong password | 401 `INVALID_CREDENTIALS` | ✅ |
| 11 sign-in attempts within 15 minutes | 429 "Too many requests" | ✅ |
| Another user / anonymous `GET` of a private memory (API and page) | 404 | ✅ |
| Private memory in Explore, map points, search or the sitemap | absent | ✅ |
| Approximate memory as seen by another user | public grid point, `address: null` | ✅ |
| Another user `PATCH` / `DELETE` | 403 | ✅ |
| Reaction set → changed → counts | one reaction moves between types | ✅ |
| Reaction on a private memory by a non-owner | 404 | ✅ |
| Duplicate report | 409 `ALREADY_REPORTED` | ✅ |
| `PATCH` with `Origin: https://evil.example` | 403 `CSRF_REJECTED` | ✅ |
| Invalid memory body | 400 with field errors | ✅ |
| Create without a session | 401 | ✅ |
| Upload a JPEG with GPS EXIF, download it | WebP, no EXIF/XMP/ICC, no camera strings | ✅ |
| Anonymous `GET` of a photo of a private memory → after publishing → after deleting the memory | 404 → 200 → 404 | ✅ |
| Upload a text file renamed to `.jpg` | 415 `UNSUPPORTED_IMAGE` | ✅ |
| **Live geocoding** without a key (Photon): place search, address → coordinates, coordinates → address | real results, e.g. "Brandenburg Gate, Pariser Platz 1, Berlin" | ✅ |
| **Live geocoding with Geoapify** (key in `.env`): `/api/geocode/status` reports Geoapify; search "Eiffel Tower", forward, reverse (56.9496, 24.1052 → "Pils iela 23, Riga") | real results; "Powered by Geoapify" in the dropdown and on the map | ✅ |
| The Geoapify key in the browser | absent from the page HTML, the JavaScript bundles and the server log | ✅ |
| Reverse geocoding of a point in the open ocean (Geoapify) | 404 `NO_RESULTS`. Before the fix, Geoapify's nameless placeholder 4,000 km away was accepted as an address | ✅ |
| Live geocoding: nonsense query / point in the ocean / 1-character query | empty list / 404 `NO_RESULTS` / 400 | ✅ |
| New memory without an address | city, country and address filled in by server-side reverse geocoding (checked with both providers) | ✅ |
| Geocoding switched off (`GEOCODING_PROVIDER=none`) | 503 `GEOCODING_NOT_CONFIGURED` with a readable message | ✅ (Vitest) |
| `/me` without a session | 307 redirect to `/login` | ✅ |
| `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, `/opengraph-image` | 200 | ✅ |
| Security headers on pages | CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` | ✅ |

## SEO and server rendering

The raw HTML returned by the server (no JavaScript) was checked for every public page (18 Dec 2026): `<html lang="en">` (now the interface language, English by default), a unique `<title>` and meta description, a canonical URL, Open Graph and Twitter tags, a real `<h1>`, and on story pages the full story text and JSON-LD (`Article`). Profile, sign-in, registration, edit and admin pages send `noindex`.

**Bug found and fixed:** `robots.txt` contained `Disallow: /me`. Because robots rules are prefix matches, this also blocked every public story page under `/memories/…`; Lighthouse's "Page is blocked from indexing" check found it. The rule is now `/me$` and `/me?`, and `seo.test.ts` guards against regressions.

## Lighthouse

Measured on **18 December 2026**, before the interface languages, account settings and story translation were added; not re-measured since. Lighthouse 12 in Chromium (headless) against the production build, default mobile (slow 4G, 4× CPU slowdown) and desktop profiles:

| Page | Performance (mobile / desktop) | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| `/` map | 52 / 94 | 100 | 100 | 100 |
| `/explore` | 93 / 100 | 100 | 100 | 100 |
| `/memories/…` story | 59 / 99 | 100 | 100 | 100 |
| `/about` | 93 / 100 | 100 | 100 | 100 |
| `/login` | 93 / 100 | 100 | 100 | 63, because it is intentionally `noindex` |

Before the audit, the story page scored 66 for SEO (the `robots.txt` bug) and 49 / 79 for performance. Since then MapLibre is loaded lazily everywhere, the story page's mini-map only when it scrolls near the viewport, and the first story photo is fetched with high priority. The observed first and largest paint on the map and story pages happen at 0.3–0.5 s. The lower simulated mobile scores come from downloading and parsing ~1 MB of map JavaScript on a throttled CPU.

## Static checks (19 Dec 2026)
- `eslint` (Next.js core-web-vitals and React Compiler rules): **0 errors, 0 warnings**
- `tsc --noEmit`: **0 errors**
- `next build`: **success, no warnings**
- `npm audit`: **0 vulnerabilities**. The Prisma CLI pinned a version of `effect` with a ReDoS advisory; an npm `overrides` entry moves it to the patched 3.22.x release.

## Not verified
- Real mobile devices and screen readers. Mobile layouts were tested with Playwright device emulation, and accessibility with axe-core and Lighthouse.
- Lighthouse after the interface languages, account settings and story translation were added.
- The Latvian and Russian interface texts have not been reviewed by a native speaker.
