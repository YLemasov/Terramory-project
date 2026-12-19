import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import { msg } from "@/i18n/msg";
import { localeFromRequest, translatorFor } from "@/i18n/server";
import { fieldErrors } from "@/lib/validation";

/**
 * An error that is safe to show to the client. `message` and `details` may be
 * msg() strings; they are translated into the caller's language in errorResponse.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, string>,
    public headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export type Thing = "memory" | "photo" | "user" | "report" | "avatar";
export const notFound = (what: Thing = "memory") =>
  new ApiError(404, "NOT_FOUND", msg("errors.notFound", { what: msg(`errors.things.${what}`) }));
export const forbidden = (message = msg("errors.forbidden")) => new ApiError(403, "FORBIDDEN", message);
export const unauthorized = () => new ApiError(401, "UNAUTHORIZED", msg("errors.unauthorized"));

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function errorResponse(err: unknown, locale: Locale = DEFAULT_LOCALE) {
  const t = translatorFor(locale);
  const translateAll = (fields: Record<string, string>) =>
    Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, t.message(v)]));
  if (err instanceof ApiError) {
    return json(
      { error: { code: err.code, message: t.message(err.message), ...(err.details ? { fields: translateAll(err.details) } : {}) } },
      { status: err.status, headers: err.headers },
    );
  }
  if (err instanceof z.ZodError) {
    const fields = translateAll(fieldErrors(err));
    return json(
      { error: { code: "VALIDATION_ERROR", message: Object.values(fields)[0] ?? t("validation.invalidInput"), fields } },
      { status: 400 },
    );
  }
  console.error("[api] unexpected error", err);
  return json({ error: { code: "INTERNAL_ERROR", message: t("errors.internal") } }, { status: 500 });
}

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>;

/** Wraps a route handler with uniform error handling. */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return errorResponse(err, localeFromRequest(req));
    }
  };
}

const MAX_JSON_BYTES = 64 * 1024;

/** Reads and validates a JSON body with a size limit. */
export async function readJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", msg("errors.expectedJson"));
  }
  const raw = await req.text();
  if (raw.length > MAX_JSON_BYTES) throw new ApiError(413, "PAYLOAD_TOO_LARGE", msg("errors.bodyTooLarge"));
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "INVALID_JSON", msg("errors.invalidJson"));
  }
  return schema.parse(data);
}

export function searchParamsObject(req: NextRequest) {
  return Object.fromEntries(req.nextUrl.searchParams.entries());
}

export function clientIp(req: Request) {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}
