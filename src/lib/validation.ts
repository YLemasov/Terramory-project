import { z } from "zod";
import {
  CATEGORY_IDS,
  LIMITS,
  LOCATION_PRECISIONS,
  MAP_MODES,
  REACTION_TYPES,
  REPORT_REASON_IDS,
  SORT_IDS,
  VISIBILITIES,
} from "./constants";
import { msg } from "@/i18n/msg";

/** Field names for messages; see src/i18n/messages/validation.ts. */
const F = {
  name: msg("validation.fields.name"),
  title: msg("validation.fields.title"),
  story: msg("validation.fields.story"),
  address: msg("validation.fields.address"),
  details: msg("validation.fields.details"),
  search: msg("validation.fields.search"),
  date: msg("validation.fields.date"),
  username: msg("validation.fields.username"),
  email: msg("validation.fields.email"),
  password: msg("validation.fields.password"),
  currentPassword: msg("validation.fields.currentPassword"),
  newPassword: msg("validation.fields.newPassword"),
};
const required = (label: string) => msg("validation.required", { label });

/** Removes ASCII control characters (except newlines and tabs) and trims. */
export function cleanText(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

const text = (min: number, max: number, label: string) =>
  z
    .string({ error: required(label) })
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(min, min <= 1 ? required(label) : msg("validation.minLength", { label, min }))
        .max(max, msg("validation.maxLength", { label, max })),
    );

const optionalText = (max: number, label: string) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(max, msg("validation.maxLength", { label, max })))
    .transform((v) => (v.length ? v : null))
    .nullish();

export const usernameSchema = z
  .string({ error: required(F.username) })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,24}$/, msg("validation.usernameFormat"));

export const emailSchema = z
  .string({ error: required(F.email) })
  .trim()
  .toLowerCase()
  .pipe(z.email(msg("validation.emailInvalid")).max(254));

export const passwordSchema = z
  .string({ error: required(F.password) })
  .min(8, msg("validation.minLength", { label: F.password, min: 8 }))
  .max(128, msg("validation.maxLength", { label: F.password, max: 128 }));

export const registerSchema = z.object({
  username: usernameSchema,
  displayName: text(1, 50, F.name),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, required(F.email)).max(254),
  password: z.string().min(1, required(F.password)).max(128),
});

export const profileUpdateSchema = z
  .object({
    displayName: text(1, 50, F.name).optional(),
    username: usernameSchema.optional(),
  })
  .refine((v) => v.displayName !== undefined || v.username !== undefined, msg("validation.nothingToUpdate"));

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string({ error: required(F.currentPassword) }).min(1, required(F.currentPassword)).max(128),
    newPassword: z
      .string({ error: required(F.newPassword) })
      .min(8, msg("validation.minLength", { label: F.newPassword, min: 8 }))
      .max(128, msg("validation.maxLength", { label: F.newPassword, max: 128 })),
    confirmPassword: z.string({ error: msg("validation.passwordsDoNotMatch") }),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: msg("validation.passwordsDoNotMatch") })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: msg("validation.passwordUnchanged") });

/** YYYY-MM-DD between 1900-01-01 and today (+1 day of timezone slack). */
export const eventDateSchema = z
  .string({ error: required(F.date) })
  .regex(/^\d{4}-\d{2}-\d{2}$/, msg("validation.dateFormat"))
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), msg("validation.dateInvalid"))
  .refine((v) => v >= "1900-01-01", msg("validation.dateTooEarly"))
  .refine((v) => new Date(`${v}T00:00:00Z`).getTime() <= Date.now() + 36 * 3600 * 1000, msg("validation.dateInFuture"));

export const memoryCreateSchema = z.object({
  title: text(1, LIMITS.titleMax, F.title),
  description: text(1, LIMITS.descriptionMax, F.story),
  latitude: z.number({ error: required(msg("validation.fields.latitude")) }).min(-90, msg("validation.latitudeRange")).max(90, msg("validation.latitudeRange")),
  longitude: z.number({ error: required(msg("validation.fields.longitude")) }).min(-180, msg("validation.longitudeRange")).max(180, msg("validation.longitudeRange")),
  address: optionalText(LIMITS.addressMax, F.address),
  category: z.enum(CATEGORY_IDS, { error: msg("validation.chooseCategory") }),
  eventDate: eventDateSchema,
  visibility: z.enum(VISIBILITIES).default("PRIVATE"),
  locationPrecision: z.enum(LOCATION_PRECISIONS).default("EXACT"),
});
export type MemoryCreateInput = z.infer<typeof memoryCreateSchema>;

export const memoryUpdateSchema = z
  .object({
    title: text(1, LIMITS.titleMax, F.title),
    description: text(1, LIMITS.descriptionMax, F.story),
    latitude: z.number().min(-90, msg("validation.latitudeRange")).max(90, msg("validation.latitudeRange")),
    longitude: z.number().min(-180, msg("validation.longitudeRange")).max(180, msg("validation.longitudeRange")),
    address: optionalText(LIMITS.addressMax, F.address),
    category: z.enum(CATEGORY_IDS),
    eventDate: eventDateSchema,
    visibility: z.enum(VISIBILITIES),
    locationPrecision: z.enum(LOCATION_PRECISIONS),
  })
  .partial()
  .refine((v) => (v.latitude === undefined) === (v.longitude === undefined), {
    message: msg("validation.coordinatesTogether"),
  });
export type MemoryUpdateInput = z.infer<typeof memoryUpdateSchema>;

export const reactionSchema = z.object({ type: z.enum(REACTION_TYPES, { error: msg("validation.unknownReaction") }) });

export const reportSchema = z.object({
  reason: z.enum(REPORT_REASON_IDS, { error: msg("validation.chooseReason") }),
  details: optionalText(LIMITS.reportDetailsMax, F.details),
});

export const reportActionSchema = z.object({ action: z.enum(["dismiss", "hide", "restore"]) });

const csvEnum = <T extends string>(values: readonly [T, ...T[]]) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").filter(Boolean) : []))
    .pipe(z.array(z.enum(values)).max(values.length));

const optionalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .or(z.literal("").transform(() => undefined));

export const listQuerySchema = z.object({
  mode: z.enum(MAP_MODES).default("explore"),
  bbox: z.string().max(200).optional(),
  categories: csvEnum(CATEGORY_IDS),
  from: optionalDate,
  to: optionalDate,
  sort: z.enum(SORT_IDS).default("newest"),
  ids: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").filter(Boolean) : []))
    .pipe(z.array(z.string().regex(/^[a-z0-9]{10,40}$/i)).max(200)),
  q: optionalText(100, F.search).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export const pointsQuerySchema = z.object({
  mode: z.enum(MAP_MODES).default("explore"),
  bbox: z.string().max(200),
  categories: csvEnum(CATEGORY_IDS),
  from: optionalDate,
  to: optionalDate,
});

export const geocodeSearchSchema = z.object({
  q: z.string().trim().min(2, msg("validation.searchTooShort")).max(200),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
  limit: z.coerce.number().int().min(1).max(10).default(6),
});

export const reverseGeocodeSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

/** Flattens a ZodError into { field: message } for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
