# REST API reference

Base URL: `http://localhost:3000/api`. Every response is JSON (except image endpoints) and is sent with `Cache-Control: no-store`.

**Authentication**: a session cookie (`terramory_session`, HTTP-only), set by `register` and `login`.
**CSRF**: browsers must send same-origin `Origin` or `Sec-Fetch-Site` headers on `POST`/`PUT`/`PATCH`/`DELETE` (fetch does this automatically). Cross-origin requests get `403 CSRF_REJECTED`.
**Language**: error messages are returned in the interface language from the `terramory_locale` cookie (`en`, `lv` or `ru`; English without the cookie). Error codes do not depend on the language.

### Errors

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Title is required", "fields": { "title": "Title is required" } } }
```

| Status | Typical codes |
|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_BBOX`, `NOT_PUBLIC`, `OWN_MEMORY`, `TOO_MANY_PHOTOS`, `NO_FILES`, `WRONG_PASSWORD` |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN`, `CSRF_REJECTED` |
| 404 | `NOT_FOUND`, `NO_RESULTS`. **Private memories of other users also return 404.** |
| 409 | `ACCOUNT_EXISTS`, `USERNAME_TAKEN`, `ALREADY_REPORTED` |
| 413 / 415 | `PAYLOAD_TOO_LARGE`, `FILE_TOO_LARGE` / `UNSUPPORTED_MEDIA_TYPE`, `UNSUPPORTED_IMAGE` |
| 429 | `RATE_LIMITED` (with a `Retry-After` header) |
| 502 / 503 | `GEOCODING_UNAVAILABLE`, `TRANSLATION_FAILED` / `GEOCODING_NOT_CONFIGURED`, `GEOCODING_RATE_LIMITED`, `GEOCODING_AUTH_FAILED`, `TRANSLATION_UNAVAILABLE`, `TRANSLATION_QUOTA`, `TRANSLATION_OFF` |

### Memory object

```jsonc
{
  "id": "cmx…",
  "title": "A proposal interrupted by pigeons",
  "description": "…",
  "latitude": 48.853, "longitude": 2.3499,     // exact for the author; public/approximate for everyone else
  "locationPrecision": "EXACT",                 // EXACT | APPROXIMATE
  "address": "…" ,                              // null for non-authors when APPROXIMATE
  "city": "Paris", "country": "France", "countryCode": "FR",
  "category": "ROMANCE",                        // FUNNY TRAVEL FRIENDSHIP FAMILY ROMANCE CHILDHOOD ADVENTURE SAD UNUSUAL OTHER
  "eventDate": "2019-05-21",
  "visibility": "PUBLIC",                       // PRIVATE | PUBLIC
  "status": "ACTIVE",                           // ACTIVE | HIDDEN
  "isDemo": true,
  "createdAt": "…", "updatedAt": "…", "publishedAt": "…",
  "author": { "id": "…", "username": "mira", "displayName": "Mira K.", "avatarUrl": null },
  "photos": [{ "id": "…", "url": "/api/photos/…", "width": 1200, "height": 800, "alt": "…" }],
  "reactions": { "counts": { "TOUCHING": 1, "FUNNY": 3, "AMAZING": 0, "SAD": 0, "RELATABLE": 0 }, "total": 4, "mine": "FUNNY" },
  "bookmarked": false,
  "isOwner": false
}
```

---

## Auth

| Method & path | Auth | Body / query | Response |
|---|---|---|---|
| `POST /auth/register` | – | `{ username, displayName, email, password }` | `201 { user }` and sets the cookie |
| `POST /auth/login` | – | `{ email, password }` | `200 { user }` and sets the cookie |
| `POST /auth/logout` | – | – | `200 { ok }`, deletes the session |
| `GET /auth/me` | optional | – | `{ user \| null }` |

Validation: `username` must match `^[a-z0-9_]{3,24}$` (lower-cased), the password must be 8–128 characters, and the email is lower-cased.

## Memories

| Method & path | Auth | Description |
|---|---|---|
| `GET /memories` | optional | List memories visible to the viewer. Query: `mode=explore\|mine`, `bbox=w,s,e,n`, `categories=A,B`, `from=YYYY-MM-DD`, `to=YYYY-MM-DD`, `ids=id1,id2`, `q=text`, `sort=newest\|popular\|event_desc\|event_asc`, `page`, `pageSize` (≤50). Returns `{ items, page, pageSize, total, totalPages }`. `mode=mine` requires sign-in |
| `POST /memories` | required | Create. Body: `{ title, description, latitude, longitude, category, eventDate, address?, visibility?=PRIVATE, locationPrecision?=EXACT }` → `201 { memory }`. City and country come from server-side reverse geocoding when configured |
| `GET /memories/:id` | optional | `{ memory }`, or 404 if it does not exist or is not visible |
| `PATCH /memories/:id` | author | Partial update with the same fields (latitude and longitude together). Publishing sets `publishedAt` |
| `DELETE /memories/:id` | author | Deletes the memory, its photos (DB and files), reactions, bookmarks and reports |
| `GET /memories/random` | – | `{ memory: { id, lat, lng } }`, a random **public** memory. `?exclude=id` |
| `POST /memories/:id/photos` | author | `multipart/form-data`: `photos` (1–4 files, JPEG/PNG/WebP/AVIF, ≤8 MB each), optional `alt` per photo → `201 { photos }`. Images are re-encoded to WebP with all metadata removed |
| `PUT /memories/:id/reaction` | required | `{ type }` sets or changes the viewer's single reaction → `{ reactions }`. Public memories only |
| `DELETE /memories/:id/reaction` | required | Removes the viewer's reaction → `{ reactions }` |
| `PUT /memories/:id/bookmark` | required | Save (idempotent) → `{ bookmarked: true }` |
| `DELETE /memories/:id/bookmark` | required | Unsave → `{ bookmarked: false }` |
| `POST /memories/:id/report` | required | `{ reason: SPAM\|HARASSMENT\|PERSONAL_INFO\|INAPPROPRIATE\|OTHER, details? }` → `201`. Once per user; not allowed on your own memory |
| `GET /memories/:id/translate` | optional | Machine translation of the title and story into the interface language, or `?to=en\|lv\|ru`. Anyone who can see the memory may translate it. → `{ translation: { title, description, sourceLang, targetLang, sameLanguage, provider: { name, url }, cached } }`. Rate limited to 30 per 10 minutes |

## Map

| Method & path | Auth | Description |
|---|---|---|
| `GET /map/points` | optional | Query: `bbox` (required), `mode`, `categories`, `from`, `to`. Returns `{ points: [{ id, lat, lng, category }], stats: { stories, authors }, truncated }`, at most 3,000 points, newest first |

## Photos and avatars

| Method & path | Auth | Description |
|---|---|---|
| `GET /photos/:id` | depends | WebP image, served only if the viewer may see the parent memory (otherwise 404). Public: `Cache-Control: public, max-age=3600`; private: `private, no-store` |
| `DELETE /photos/:id` | author | Remove one photo |
| `GET /avatars/:userId` | – | Public profile picture (WebP, 256×256) |

## Current user

| Method & path | Auth | Description |
|---|---|---|
| `GET /me` | required | `{ user }` |
| `PATCH /me` | required | `{ displayName?, username? }` (at least one). A username that belongs to someone else → 409 `USERNAME_TAKEN` |
| `POST /me/password` | required | `{ currentPassword, newPassword, confirmPassword }` → `{ ok: true }`. A wrong current password → 400 `WRONG_PASSWORD`; the new password must be 8–128 characters, match the confirmation and differ from the current one. Every other session of the user is signed out. Rate limited like sign-in |
| `POST /me/avatar` | required | `multipart/form-data` `avatar` (≤4 MB); cropped to 256×256, metadata removed |
| `DELETE /me/avatar` | required | Remove the avatar |
| `GET /me/stats` | required | `{ stats: { total, public, private, countries, countryList, cities, reactionsReceived, bookmarks, byCategory, byYear, firstEvent, lastEvent } }` |
| `GET /me/bookmarks` | required | Saved memories that are still visible, paginated (`?page=`) |
| `GET /me/timeline` | required | The viewer's memories ordered by event date. `?visibility=PUBLIC\|PRIVATE` |

## Geocoding (server-side proxy to Geoapify or Photon)

The browser never calls a geocoding service directly. The server uses **Geoapify** when `GEOAPIFY_API_KEY` is set, and the keyless public **Photon** service (OpenStreetMap data) otherwise; `GEOCODING_PROVIDER` can force `geoapify`, `photon` or `none`. Any API key stays on the server. Results from both services are normalised to `{ label, line1, line2, lat, lon, city, country, countryCode, type }`, de-duplicated and cached for 24 h. Requests are rate limited (40/min per user or IP).

| Method & path | Query | Description |
|---|---|---|
| `GET /geocode/search` | `q` (2–200 chars), optional `lat`, `lon` (proximity bias), `limit` (≤10) | Address and place **autocomplete** → `{ results, provider: { name, url } }` |
| `GET /geocode/forward` | `q` | **Address → coordinates**: best match → `{ result }`, or 404 `NO_RESULTS` |
| `GET /geocode/reverse` | `lat`, `lon` | **Coordinates → address** → `{ result }`, or 404 `NO_RESULTS` |
| `GET /geocode/status` | – | `{ configured: boolean, provider: { name, url } \| null }` |

## Translation (server-side proxy to DeepL or MyMemory)

The browser never calls a translation service directly. The server uses **DeepL** when `DEEPL_API_KEY` is set (free plan: 500,000 characters a month), and the keyless public **MyMemory** service otherwise; `TRANSLATION_PROVIDER` can force `deepl`, `mymemory` or `none`. The key stays on the server. Each translation is stored in the `MemoryTranslation` table and reused until the title or story changes. See `GET /memories/:id/translate` above.

## Moderation (admin only)

| Method & path | Description |
|---|---|
| `GET /admin/reports?status=OPEN\|ACTIONED\|DISMISSED` | `{ reports }` with reporter, reason and memory excerpt |
| `PATCH /admin/reports/:id` | `{ action: "hide" \| "restore" \| "dismiss" }`. `hide` sets the memory to `HIDDEN` and resolves all its open reports |

## Example session (curl)

```bash
B=http://localhost:3000/api
curl -c jar -H 'Content-Type: application/json' \
  -d '{"email":"demo@terramory.local","password":"demo-password-123"}' $B/auth/login
curl -b jar -H 'Content-Type: application/json' \
  -d '{"title":"Hello","description":"First memory","latitude":56.95,"longitude":24.11,"category":"OTHER","eventDate":"2024-05-01"}' \
  $B/memories
curl "$B/map/points?bbox=-180,-85,180,85"
```
