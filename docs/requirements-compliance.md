# Requirements compliance

How Terramory meets the coursework brief for **UFCE4W-30-2 Web Development and User Experience (2026/2027), component PROJ**. Every row points to the code that implements the requirement and to the evidence that it works. Unless a row says otherwise, the evidence comes from the test run of 19 December 2026 against the production build (`next build` + `next start`); see [testing.md](testing.md) for the full test lists, results and the dates of the older measurements.

Status: ✅ met and verified · ⚠️ met with a documented limitation

## 1. Overall requirements of the brief (Section 2)

| # | Requirement | How Terramory meets it | Where | Evidence | Status |
|---|---|---|---|---|---|
| 1 | **Back-end and front-end** | One Next.js 16 application. The **front-end** is React 19: server components for pages plus interactive client components (map, forms, panels). The **back-end** is a REST API of 27 Route Handler files (35 endpoints) over a service layer that holds all business and privacy rules. | `src/app/**/page.tsx`, `src/components/**`; `src/app/api/**/route.ts`, `src/lib/server/*` | API reference [api.md](api.md); 75 Vitest tests, most of which call the service layer directly; 21 Playwright scenarios drive the UI end to end | ✅ |
| 2 | **User session management** | Registration, sign-in and sign-out. Passwords are hashed with scrypt. A session is a random 256-bit token in an **HTTP-only, SameSite=Lax cookie** (`Secure` over HTTPS). Only the token's SHA-256 hash is stored in the `Session` table, with a 30-day expiry. Every protected route and page checks the session **on the server**. Users can change their username and their password in the profile; changing the password requires the current one and signs out every other session. Sign-in, registration and password changes are rate limited. | `src/lib/server/auth.ts`, `password.ts`, `users.ts`, `rate-limit.ts`, `src/app/api/auth/*`, `src/app/api/me/*`, `prisma/schema.prisma` (`Session`) | `security.test.ts` (hashing, tokens, rate limiter); e2e: register / sign-in / sign-out, username and password change, "password change signs out other sessions"; curl: 401 without a session, 307 redirect from `/me`, 400 for a wrong current password | ✅ |
| 3 | **Integration with an external API (using the back-end)** | Two external APIs, both called only from the server. **Geocoding**: address autocomplete, address → coordinates and coordinates → address through **Geoapify** (API key in `.env`) or, without a key, the keyless **Photon** geocoder; results are normalised, de-duplicated, cached for 24 h and returned in the interface language. **Translation**: the "Translate" button under each story calls our `/api/memories/:id/translate`, and the server calls **DeepL** (API key in `.env`) or, without a key, the keyless **MyMemory** service; translations are stored in the database and reused until the story is edited. Errors (rate limit, quota, bad key, outage, no results) become clear messages. **OpenFreeMap** vector tiles draw the map. | `src/lib/server/geocoding.ts`, `translation.ts`, `src/app/api/geocode/*`, `src/app/api/memories/[id]/translate`, `src/components/map/SearchBox.tsx`, `src/components/memory/TranslateBar.tsx` | `geocoding.test.ts`, `translation.test.ts` (provider choice, request format, caching, error paths, the key is sent only to the provider); live checks with Geoapify, Photon, DeepL and MyMemory; neither key appears in the HTML, the browser JavaScript or the server log | ✅ |
| 4 | **Responsive design for different devices** | Mobile-first Tailwind layout. On desktop: a left control panel and a side story panel. On phones: a compact top bar and a resizable **bottom sheet**. Fluid grids on the list, story and profile pages. Touch-friendly targets, `viewport-fit=cover` safe areas, light and dark themes. The header adapts so the language switcher fits on a 360 px screen in all three languages. | `src/components/map/MapApp.tsx`, `src/components/ui/Sheet.tsx`, `src/components/layout/SiteHeader.tsx`, `src/app/globals.css` | `quality.spec.ts`: no horizontal scrolling on any page at 360, 768 and 1440 px; e2e mobile scenario; screenshots `docs/screenshots/11-…`, `12-…` | ✅ |
| 5 | **SEO optimisation** | Server-side rendering of every public page. Unique titles and descriptions, canonical URLs, Open Graph and Twitter cards (a generated OG image, and the story photo on story pages), JSON-LD `Article` on story pages, `sitemap.xml` with public stories only, `robots.txt`, `noindex` on private, profile, auth, edit and admin pages, a `lang` attribute that follows the interface language, semantic headings, a web manifest. | `src/app/layout.tsx`, `src/app/memories/[id]/page.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/opengraph-image.tsx` | `seo.test.ts`; curl: `<html lang="en">` by default and `lang="ru"` with the language cookie, sitemap / robots / manifest / OG image return 200; Lighthouse SEO 100 on indexable pages (measured 18 Dec 2026, see testing.md) | ✅ |
| 6 | **Communication with a database** | SQLite through the **Prisma 7** ORM: 8 related models (User, Session, Memory, MemoryPhoto, Reaction, Bookmark, Report, MemoryTranslation) with foreign keys, cascades, unique constraints and indexes for map queries. Two versioned SQL migrations and a seed script with clearly marked demo data. Transactions keep counters and password changes consistent. Bounding-box queries load only the visible map area. | `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts`, `src/lib/server/db.ts`, `memories.ts`, `translation.ts` | Integration tests run against a real migrated test database; `npm run setup` on a fresh clone | ✅ |
| 7 | **Best UI/UX practices** | Its own visual identity ("paper and ink" palette, Fraunces + Instrument Sans with Cyrillic companions), light and dark themes, the interface in **English (default), Latvian and Russian** with a flag menu, one always-visible primary action, private by default with one-click publishing, optimistic updates for reactions and bookmarks, loading, empty and error states, toasts, a confirmation before deleting, a Back button on the sign-in pages, Escape to close, keyboard navigation, a full list alternative to the map, and reduced-motion support. | `src/components/**`, `src/i18n/**`, `src/app/globals.css` | axe-core **0 violations** (WCAG 2.1 AA, both themes, all pages); axe also checked in Latvian and Russian; Lighthouse Accessibility and Best practices 100 (18 Dec 2026); screenshots in `docs/screenshots/` | ✅ |
| 8 | **Rendering** (listed among the skills to demonstrate) | A deliberate mix: **SSR** for everything that must be indexable or fast to read (story pages, `/explore`, `/about`), rendered in the visitor's language; **client-side rendering** for the interactive WebGL map; **static generation** for the icon, manifest, robots and OG image. The heavy map library is loaded lazily, so text and controls render first. | `src/app/**`, `src/components/map/LazyMiniMap.tsx`, `MapApp.tsx` | `next build` route table (static ○ vs dynamic ƒ); `/explore` works with JavaScript disabled | ✅ |

## 2. Module learning outcomes assessed (Section 1)

| Outcome | What demonstrates it |
|---|---|
| **MO2**: user interfaces that meet recognised standards of function and aesthetics, using responsive design, accessibility and usability testing | Rows 4 and 7 above; WCAG 2.1 AA checked automatically on every page; 21 scripted scenarios in a real browser; tested at three device sizes, in both themes and in three languages |
| **MO3**: a fully functional web application that meets specific requirements, shown to an external audience | Every feature works against a real database. It installs from a fresh clone with the commands in the README, without any account or API key, with demo accounts and fictional demo stories marked as such. Public stories have shareable, indexable pages |
| **MO4**: best practices in web security against common threats | See section 3 |

## 3. Security (MO4)

| Threat | Protection | Where | Evidence |
|---|---|---|---|
| Stolen passwords | scrypt with a random salt; constant-time comparison; equal timing for unknown emails | `lib/server/password.ts` | `security.test.ts` |
| Session hijacking | 256-bit random tokens; HTTP-only, SameSite=Lax cookies; only the hash is stored; expiry; sign-out deletes the session; a password change deletes every other session | `lib/server/auth.ts`, `users.ts` | `security.test.ts`, e2e |
| Account takeover from an open session | Changing the password requires the current password and is rate limited like sign-in | `app/api/me/password`, `lib/server/users.ts` | e2e; curl: 400 `WRONG_PASSWORD` |
| CSRF | Origin / `Sec-Fetch-Site` check on every state-changing API request, plus SameSite cookies | `src/proxy.ts` | `security.test.ts`; curl with a foreign `Origin` → 403 |
| SQL injection | Prisma parameterised queries only; ids validated against a strict pattern | `lib/server/*`, `lib/validation.ts` | `validation.test.ts` |
| XSS | React output escaping; user text reaches raw HTML only inside JSON-LD, where `<` is escaped; a strict Content-Security-Policy; control characters stripped from input | `next.config.ts`, `lib/validation.ts` | Response headers checked |
| Clickjacking, MIME sniffing | `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff` | `next.config.ts` | Response headers checked |
| Broken access control | Authorisation in the back-end, never only hidden in the UI. Every query passes one privacy filter; only the author edits or deletes; 404 instead of 403 so private stories cannot be discovered; translation uses the same visibility check as reading | `lib/server/memories.ts` (`visibleWhere`, `canView`) | `memories.test.ts`; curl (private story: 404 for anonymous translation, 200 for its author); e2e edit-page check |
| Private data leaks | Private memories and their photos are never returned to anyone else (list, map, photo, sitemap, random, search, translation). The approximate-location option hides the exact point and street address | `lib/server/memories.ts`, `photos.ts`, `lib/geo.ts` | `memories.test.ts`, `photos.test.ts` |
| Location leaks in photos | Every upload is re-encoded to WebP and all EXIF/GPS/XMP metadata is removed; real format detected from the bytes; size and count limits; random file names; files stored outside `public/` and served through an access-checked route | `lib/server/storage.ts`, `photos.ts` | `photos.test.ts`; e2e upload of a photo with GPS EXIF |
| Brute force and abuse | Rate limits on sign-in, registration, password changes, writes, uploads, geocoding, translation and reports; reports and moderation | `lib/server/rate-limit.ts`, `moderation.ts` | `security.test.ts` |
| Secret leakage | API keys only in `.env` (git-ignored) and only read on the server; `.env`, the database and uploads are never committed | `.gitignore`, `.env.example` | Repository scanned on 19 Dec 2026: no keys, `.env`, database or upload files; the Geoapify and DeepL keys are absent from the built browser JavaScript, the page HTML and the server log |
| Vulnerable dependencies | Up-to-date dependencies | `package.json` | `npm audit`: 0 vulnerabilities (19 Dec 2026) |

## 4. Assessment rubric, 76–100% band (Section 3)

> "The project excels in all aspects and meets or exceeds all project requirements with a high level of functionality, design, responsiveness, and SEO optimization, usage of API, connection with database … The report explains in a clear way the selection of techniques/methods/approaches and provides clear arguments for the choice."

| Rubric aspect | Evidence in the project |
|---|---|
| Functionality | Full feature set plus extras (three interface languages, story translation, account settings); 75 unit/integration and 21 end-to-end tests pass; no known functional bugs |
| Design | Own visual identity in light and dark themes; screenshots in `docs/screenshots/` |
| Responsiveness | Phone, tablet and desktop layouts (bottom sheet on phones); no horizontal scrolling at 360–1440 px |
| SEO optimisation | SSR, metadata, OG, JSON-LD, sitemap, robots, `noindex`, language-aware `lang`; Lighthouse SEO 100 on indexable pages (18 Dec 2026) |
| Usage of API | Two external APIs through the back-end (geocoding and translation), each with a keyed and a keyless provider, caching, rate limiting and error handling; a REST API of our own, documented in [api.md](api.md) |
| Connection with database | Relational schema of 8 models with migrations, constraints, indexes, transactions and seed data through Prisma |
| Justified choice of techniques (for the report) | The "Why this stack" table in [architecture.md](architecture.md) and the security table above give the arguments for each choice: sessions vs JWT, SSR vs CSR, SQLite + Prisma, MapLibre + OpenFreeMap, external APIs through the back-end, cookie-based interface language, and so on |

## 5. Recommended report contents → source material

| Recommended section of the report | Material in the repository |
|---|---|
| Analysis and description of the domain | `/about` page |
| Functional and non-functional requirements | This document; [testing.md](testing.md) |
| Overview of the architecture | [architecture.md](architecture.md): diagram, data model, request flow; [i18n.md](i18n.md) |
| Managing user sessions | architecture.md "Security and privacy"; section 3 above |
| Responsive design | Row 4 above; mobile screenshots |
| SEO optimisation | Row 5 above; Lighthouse table in testing.md |
| Communication with the database | Row 6 above; architecture.md "Data model" |
| Overall description of the application | [api.md](api.md); screenshots |

## Known limitations

- The Geoapify and DeepL keys are personal and stay out of the repository. A fresh clone uses the keyless Photon and MyMemory services until keys are added to `.env`. MyMemory translates noticeably worse than DeepL and allows about 5,000 characters a day per IP address without an account.
- The interface language is stored in a cookie and the URLs do not change, so search engines index the English version only (no `hreflang` alternates).
- Mobile performance of the map and story pages (Lighthouse 52–59 on the simulated slow phone, 94–99 on desktop, measured 18 Dec 2026) is limited by the ~1 MB WebGL map library, which is loaded lazily. Content pages scored 93–100.
- Prototype infrastructure: an in-memory rate limiter, SQLite and local photo storage (production would use Redis, PostgreSQL and object storage).
- Map markers on the WebGL canvas cannot be reached with the keyboard individually; the List view and `/explore` provide the same content accessibly.
- No email verification or password reset by email (they need an email service); the password can be changed in the profile.
