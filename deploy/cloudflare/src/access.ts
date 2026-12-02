/** Constant-time comparison; never matches an unset or short token. */
export function tokenMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected || expected.length < 32) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i]!;
  return diff === 0;
}

/**
 * Whether a path is one of the API's internal endpoints (/api/internal/…), which the Worker never
 * forwards from outside. Case-insensitive: Express matches routes regardless of case, so
 * /api/Internal/jobs/tick would otherwise reach the API.
 */
export function isInternalApiPath(pathname: string): boolean {
  return pathname.toLowerCase().startsWith('/api/internal/');
}
