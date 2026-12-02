/**
 * How long the Worker waits for the origin (the VPS, origin.ts) before answering 503 with
 * Retry-After instead of hanging. The timeouts sit above the slowest legitimate case (a slow
 * render, plus the API's own fast-fail limits such as its 5 s database pool wait), so they
 * only cut off requests that are truly stuck; writes and admin requests (exports) wait as long
 * as the API would.
 */

/** Public and personal reads (GET/HEAD). */
export const READ_TIMEOUT_MS = 25_000;
/**
 * Writes and admin requests (uploads, CSV exports, bulk actions) get as long as the API itself
 * allows a request (server.requestTimeout, apps/api/src/main.ts), so the Worker never answers
 * "try again" for a write the API is still carrying out (which could be repeated twice).
 */
export const LONG_TIMEOUT_MS = 120_000;

export function timeoutFor(method: string, pathname = '/'): number {
  if (method !== 'GET' && method !== 'HEAD') return LONG_TIMEOUT_MS;
  return pathname.startsWith('/api/admin/') ? LONG_TIMEOUT_MS : READ_TIMEOUT_MS;
}
