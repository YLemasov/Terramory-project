/**
 * Shared constants used by both the browser and the server.
 * Keep this file free of server-only imports.
 */

export const APP_NAME = "Terramory";
export const APP_TAGLINE = "Maps show what is there. Terramory shows what people lived there.";
export const APP_DESCRIPTION =
  "Terramory is a living map of memories: pin your own stories, trips and moments to any place on Earth, keep them private or share them with the world.";

/** Names are translated: t(`catalog.categories.${id}`) (see src/i18n/messages/catalog.ts). */
export const CATEGORIES = [
  { id: "FUNNY", emoji: "😄", color: "#E0A030" },
  { id: "TRAVEL", emoji: "🧭", color: "#2F8F9D" },
  { id: "FRIENDSHIP", emoji: "🫶", color: "#6C8EBF" },
  { id: "FAMILY", emoji: "🏡", color: "#B7735A" },
  { id: "ROMANCE", emoji: "🌹", color: "#C8506A" },
  { id: "CHILDHOOD", emoji: "🪁", color: "#8FAF4B" },
  { id: "ADVENTURE", emoji: "⛰️", color: "#4E7F52" },
  { id: "SAD", emoji: "🌧️", color: "#6E7A8A" },
  { id: "UNUSUAL", emoji: "✨", color: "#8A63B8" },
  { id: "OTHER", emoji: "📍", color: "#8C8577" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]];
export const CATEGORY_BY_ID: Record<CategoryId, (typeof CATEGORIES)[number]> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, (typeof CATEGORIES)[number]>;

/** Names: t(`catalog.reactions.${id}`). */
export const REACTIONS = [
  { id: "TOUCHING", emoji: "❤️" },
  { id: "FUNNY", emoji: "😂" },
  { id: "AMAZING", emoji: "😮" },
  { id: "SAD", emoji: "😢" },
  { id: "RELATABLE", emoji: "🤝" },
] as const;

export type ReactionType = (typeof REACTIONS)[number]["id"];
export const REACTION_TYPES = REACTIONS.map((r) => r.id) as [ReactionType, ...ReactionType[]];

export const VISIBILITIES = ["PRIVATE", "PUBLIC"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const LOCATION_PRECISIONS = ["EXACT", "APPROXIMATE"] as const;
export type LocationPrecision = (typeof LOCATION_PRECISIONS)[number];

/** Names: t(`catalog.reportReasons.${id}`). */
export const REPORT_REASONS = [
  { id: "SPAM" },
  { id: "HARASSMENT" },
  { id: "PERSONAL_INFO" },
  { id: "INAPPROPRIATE" },
  { id: "OTHER" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["id"];
export const REPORT_REASON_IDS = REPORT_REASONS.map((r) => r.id) as [ReportReason, ...ReportReason[]];

/** Names: t(`catalog.sorts.${id}`). */
export const SORTS = [
  { id: "newest" },
  { id: "popular" },
  { id: "event_desc" },
  { id: "event_asc" },
] as const;
export type SortId = (typeof SORTS)[number]["id"];
export const SORT_IDS = SORTS.map((s) => s.id) as [SortId, ...SortId[]];

export const MAP_MODES = ["explore", "mine"] as const;
export type MapMode = (typeof MAP_MODES)[number];

export const LIMITS = {
  titleMax: 120,
  descriptionMax: 5000,
  addressMax: 300,
  photosPerMemory: 4,
  photoMaxBytes: 8 * 1024 * 1024,
  avatarMaxBytes: 4 * 1024 * 1024,
  reportDetailsMax: 1000,
  mapPointsMax: 3000,
} as const;

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
