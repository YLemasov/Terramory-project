# Architecture

## Overview

Terramory is a single **Next.js 16 (App Router)** application. One Node.js process serves both:

- the **frontend**: server-rendered pages plus interactive client components such as the map and the forms;
- the **backend**: a REST API implemented with Route Handlers under `src/app/api/**`.

```
 Browser ──────────────────────────────────────────────────────────────┐
   │  React client components (MapLibre map, forms, panels)            │
   │  fetch('/api/…')  (same origin, cookie session)                   │
   ▼                                                                   │
 Next.js server                                                        │
   ├─ src/proxy.ts          CSRF check for every non-GET /api request  │
   ├─ app/api/**/route.ts   thin HTTP layer: auth, rate limit, Zod     │
   ├─ app/**/page.tsx       Server Components (SSR pages, metadata)    │
   └─ lib/server/*          service layer (business rules, privacy)    │
         ├─ memories.ts  photos.ts  moderation.ts  users.ts            │
         ├─ auth.ts  password.ts  rate-limit.ts  http.ts               │
         ├─ storage.ts ── sharp ──► data/uploads/ (outside public/)    │
         ├─ geocoding.ts ─────────► api.geoapify.com (key in .env)     │
         │                     or ► photon.komoot.io (keyless)        │
         ├─ translation.ts ───────► api-free.deepl.com (key in .env)   │
         │                     or ► api.mymemory.translated.net        │
         └─ db.ts ── Prisma 7 ────► SQLite  data/terramory.db          │
                                                                       │
 Browser ──► tiles.openfreemap.org   (vector tiles, styles, glyphs) ◄──┘
```

### Why this stack

| Decision | Reason |
|---|---|
| Next.js Route Handlers instead of a separate Express server | One codebase and one process. The API and the server-rendered pages share the same service layer and types. This satisfies "backend REST API via Route Handlers". |
| Service layer in `lib/server` | Route Handlers and Server Components call the same functions (`listMemories`, `getMemory`…). Access rules live in one place, and they can be tested without HTTP. |
| Prisma 7 + SQLite (better-sqlite3 adapter) | Zero-setup local database that can be committed as migrations. Prisma 7 requires a driver adapter; better-sqlite3 is the official SQLite one. Switching to PostgreSQL later means changing the provider and adapter. |
| String columns instead of native enums | Keeps the schema portable between SQLite and PostgreSQL. The allowed values are enforced by Zod (`src/lib/constants.ts`). |
| MapLibre GL + OpenFreeMap | Open-source vector map, no API key, no usage fees. The style is customised at runtime: own palette, POI layers removed. |
| Geocoding via the backend (Geoapify, Photon fallback) | The university brief requires an external API integrated through the back-end. The browser only calls our `/api/geocode/*` routes, so the key never reaches it, results are cached and normalised, and errors are mapped to clear messages. Geoapify has the better autocomplete but needs a personal key; the keyless Photon fallback means a fresh checkout (for example on an examiner's computer) still exercises the real external API without anyone creating an account. |
| MapLibre loaded lazily | The map library is ~1 MB of JavaScript. `next/dynamic` loads it after the first render, so the panel, search and story text appear and respond immediately; on story and edit pages the mini-map is only downloaded when it scrolls near the viewport, behind a placeholder of the same size (no layout shift). |
| `cacheComponents` disabled | Almost every page depends on the session cookie. The classic dynamic rendering model is simpler and fully supported in Next 16. |
| scrypt from `node:crypto` | A memory-hard password hash with no native dependency. Its parameters are stored with each hash, so they can be raised later. |
| Own small i18n layer instead of a library | Three languages, one dictionary per area with all languages side by side, checked by TypeScript (a missing translation fails the build). The language is a cookie read on the server, so pages are rendered in the right language without a client-side flash, and English stays the default. Details in [i18n.md](i18n.md). |
| Cookie-based language, unchanged URLs | Simple and keeps every existing link, the sitemap and the canonical URLs valid. The trade-off is that search engines index the English version only. |
| Story translation via the backend (DeepL, MyMemory fallback) | Same pattern as geocoding: the key stays on the server, results are stored in the database so each story is translated at most once per language, and the keyless fallback lets a fresh checkout use the feature without an account. |

## Data model

```
User 1─* Session
User 1─* Memory 1─* MemoryPhoto
User 1─* Reaction *─1 Memory      (unique userId+memoryId)
User 1─* Bookmark *─1 Memory      (unique userId+memoryId)
User 1─* Report   *─1 Memory      (unique reporterId+memoryId)
Memory 1─* MemoryTranslation      (unique memoryId+targetLang)
```

Every relation cascades on delete: deleting a user or a memory removes its sessions, photos, reactions, bookmarks, reports and stored translations. Photo files are removed from disk by the service layer.

| Model | Notable fields |
|---|---|
| **User** | `username` (unique, lower-case handle), `displayName`, `email` (unique, lower-case), `passwordHash` (`scrypt$N$r$p$salt$hash`), `avatarPath`, `role` (`USER`/`ADMIN`) |
| **Session** | `id` = **SHA-256 of the cookie token** (the raw token is never stored), `userId`, `expiresAt` (30 days), `userAgent` |
| **Memory** | `title`, `description`, exact `latitude`/`longitude`, **`publicLatitude`/`publicLongitude`** (what others see), `locationPrecision` (`EXACT`/`APPROXIMATE`), `address`, `city`, `country`, `countryCode`, `category`, `eventDate`, `visibility` (`PRIVATE`/`PUBLIC`), `status` (`ACTIVE`/`HIDDEN`), `isDemo`, denormalised `reactionCount`, `publishedAt` |
| **MemoryPhoto** | `filePath` (storage key), `width`, `height`, `sizeBytes`, `altText`, `position` |
| **Reaction** | `type` ∈ `TOUCHING, FUNNY, AMAZING, SAD, RELATABLE` |
| **Bookmark** | `userId`, `memoryId` |
| **Report** | `reason`, `details`, `status` (`OPEN`/`DISMISSED`/`ACTIONED`), `resolvedAt` |
| **MemoryTranslation** | `targetLang` (`en`/`lv`/`ru`), `sourceHash` (SHA-256 of the translated title and story), `sourceLang`, translated `title` and `description`, `provider` |

**Indexes**: `(visibility, status, publicLatitude, publicLongitude)` for Explore bounding-box queries, `(userId, latitude, longitude)` for My memories, `(userId, createdAt)`, `(category)`, `(eventDate)`, `(memoryId, type)` on reactions and `(status, createdAt)` on reports.

`reactionCount` is updated in the same transaction as the reaction insert or delete, so "Most loved" sorting does not need a join.

## Request flow example: opening the map

1. `app/page.tsx` (Server Component) reads the session, checks whether geocoding is configured, and renders `<MapApp>`.
2. MapLibre loads the OpenFreeMap style. `customizeBaseStyle` removes POI layers and applies the palette, and our GeoJSON cluster source is added.
3. On every `moveend` the client sends `GET /api/map/points?mode&bbox&filters`, debounced, with the previous request aborted.
4. `mapPoints()` builds a Prisma `where` with `buildWhere()`, which **always** appends `visibleWhere(viewer)`, then returns light points (id, position, category) plus `{stories, authors}` for the area.
5. Clicking a cluster gets its leaf ids from MapLibre and sends `GET /api/memories?ids=…`. The full DTOs pass through `toDTOs()`, which applies per-viewer privacy (exact or approximate coordinates, address hiding).

## Security and privacy

| Threat | Mitigation | Where |
|---|---|---|
| Password theft | scrypt (N=2¹⁵, r=8, p=1, 16-byte salt, 64-byte key), `timingSafeEqual`, dummy hash for unknown emails | `lib/server/password.ts`, `users.ts` |
| Session hijacking | 256-bit random token in an **HttpOnly, SameSite=Lax** cookie (`Secure` on HTTPS). The DB stores only its SHA-256. 30-day expiry, deleted on logout; a password change (which needs the current password) deletes all other sessions | `lib/server/auth.ts`, `users.ts` |
| CSRF | SameSite cookies, plus `proxy.ts` rejecting non-GET API calls whose `Origin` host differs from `Host` or whose `Sec-Fetch-Site` is cross-site | `src/proxy.ts` |
| SQL injection | Prisma query builder only, no raw SQL. Ids validated with a strict regex | `lib/server/*`, `lib/validation.ts` |
| XSS | React escaping, no user HTML. JSON-LD escaped (`<` → `<`). **CSP** header (`default-src 'self'`, only the OpenFreeMap host allowed), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy` | `next.config.ts` |
| Invalid input | Zod schemas on every body and query (lengths, ranges, enums, real calendar dates, no future events, control characters stripped). JSON bodies limited to 64 KB | `lib/validation.ts`, `lib/server/http.ts` |
| Broken access control | `visibleWhere()` / `canView()` in every read path. Owner checks for edit, delete and photos. Admin check for moderation. Private items return **404** | `lib/server/memories.ts`, `photos.ts`, `moderation.ts` |
| Location privacy | Approximate mode snaps the public point to the centre of a ~2 km grid cell (deterministic, so repeated edits cannot be averaged out). Non-owners never receive the exact coordinates or street address | `lib/geo.ts`, `toDTOs()` |
| Photo metadata | sharp re-encodes to WebP without `withMetadata()`, so **EXIF, GPS, XMP and ICC are dropped**. EXIF orientation is applied first | `lib/server/storage.ts` |
| Malicious uploads | Size limits (8 MB photo, 4 MB avatar), max 4 photos, format sniffed from the bytes, pixel limit (decompression bombs), random UUID file names, path-traversal guard, files served with `nosniff` | `lib/server/storage.ts`, `photos.ts` |
| Abuse / brute force | Fixed-window rate limits per IP or user: login and password change 10/15 min, register 5/h, writes 60/min, uploads 20/10 min, geocoding 40/min, translation 30/10 min, reports 10/h (×10 in development) | `lib/server/rate-limit.ts` |
| Open redirect after login | `next` parameter accepted only if it is a same-site relative path | `components/auth/AuthForm.tsx` |
| Leaking private pages to search engines | `noindex` on private, profile, auth, edit and admin pages. The sitemap includes public stories only. `robots.txt` disallows private areas | `app/**/page.tsx`, `app/sitemap.ts`, `app/robots.ts` |

## Frontend structure

| Component | Role |
|---|---|
| `map/MapApp.tsx` | Map page state machine: mode, filters, viewport, panels, draft pin, toasts |
| `map/MapCanvas.tsx` | Imperative MapLibre wrapper: style swap per theme, cluster layers, click handling, draggable draft marker |
| `map/SearchBox.tsx` | ARIA combobox for address autocomplete (Geoapify or Photon), with a coordinate fallback |
| `map/StoriesPanel.tsx` | Paginated, sortable list of `MemoryCard`s for a set of ids or a bounding box |
| `memory/MemoryCard.tsx` | Story display: reactions, bookmark, share, report, owner actions |
| `memory/TranslateBar.tsx` | "Translate" control under a story; shows the original language and the provider, and switches back to the original |
| `profile/AccountSettings.tsx` | Username and password change forms on the profile page |
| `ui/LanguageSwitcher.tsx` | Flag menu for English, Latvian and Russian (top right on every page) |
| `auth/BackButton.tsx` | Back button on the sign-in and registration pages |
| `memory/MemoryForm.tsx` | Create and edit form with reverse geocoding, photo picker and privacy options |
| `ui/Sheet.tsx` | Side panel on desktop, bottom sheet on mobile |
| `ui/theme.tsx` | Light/dark/system theme using `useSyncExternalStore` and a no-flash inline script |

### Design system
A warm "paper and ink" palette with a terracotta accent, defined as CSS variables in `globals.css` and mapped to Tailwind tokens (`bg-surface`, `text-ink`, `bg-accent`, …). Each theme has its own values (not an automatic inversion), and the map base style is re-tinted to match. Typography pairs **Fraunces** (display serif) with **Instrument Sans** (UI); **Literata** and **Golos Text** supply the Cyrillic letters for Russian, loaded only for that character range.

## External services

| Service | Used for | Key | Failure behaviour |
|---|---|---|---|
| OpenFreeMap | Vector tiles, styles, fonts | none | The map shows an error toast; `/explore` still works |
| Geoapify | Autocomplete, forward and reverse geocoding | `GEOAPIFY_API_KEY` (server only) | 503 `GEOCODING_RATE_LIMITED`, 503 `GEOCODING_AUTH_FAILED`, 502 `GEOCODING_UNAVAILABLE`, 404 `NO_RESULTS`. Memory creation never fails because of geocoding |
| Photon (komoot) | The same three operations when no Geoapify key is set | none | The same error codes; `GEOCODING_PROVIDER=none` switches search off (503 `GEOCODING_NOT_CONFIGURED`) |
| DeepL API Free | Story translation | `DEEPL_API_KEY` (server only) | 503 `TRANSLATION_QUOTA` (monthly limit), 503 `TRANSLATION_UNAVAILABLE` (outage or rejected key), 502 `TRANSLATION_FAILED` |
| MyMemory | Story translation when no DeepL key is set | none | The same error codes; `TRANSLATION_PROVIDER=none` switches translation off (503 `TRANSLATION_OFF`) |

Geocoding responses are cached in memory for 24 h (up to 1,000 entries) and requests carry an identifying `User-Agent`, as Photon's fair-use policy asks. The provider in use is credited in the search dropdown and in the map attribution ("Powered by Geoapify" is required on Geoapify's free plan).
