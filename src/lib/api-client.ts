/**
 * Small typed fetch wrapper for the browser. Error messages may be msg()
 * strings: show them with `t.message(err.message)`.
 */
import { msg } from "@/i18n/msg";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      credentials: "same-origin",
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiClientError(0, "NETWORK_ERROR", msg("errors.network"));
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error;
    throw new ApiClientError(res.status, e?.code ?? "HTTP_ERROR", e?.message ?? msg("errors.requestFailed", { status: res.status }), e?.fields);
  }
  return body as T;
}
