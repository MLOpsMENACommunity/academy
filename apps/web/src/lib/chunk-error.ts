/**
 * A tab opened before a deploy still runs the old build's JavaScript. When it navigates, it asks
 * for that build's page chunks, which the new server no longer has, and the page crashes with
 * "Application error: a client-side exception". Reloading the page loads the new build.
 */

/** True for a failed load of a JavaScript or CSS chunk (webpack names it ChunkLoadError). */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'ChunkLoadError' ||
    /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i.test(
      error.message,
    )
  );
}

const KEY = 'academy:chunk-reload';
/** Reloads tried within this many ms of each other count as a loop: stop and show the error. */
const LOOP_MS = 30_000;

/**
 * Reloads the page once for this address. Returns false (and does nothing) when it already
 * reloaded for it in the last 30 seconds, so a chunk that is really missing can't loop.
 */
export function reloadOnce(): boolean {
  const here = window.location.pathname + window.location.search;
  try {
    const last = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as { at: number; path: string } | null;
    if (last && last.path === here && Date.now() - last.at < LOOP_MS) return false;
    window.sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), path: here }));
  } catch {
    // No sessionStorage (private mode, blocked storage): reload anyway; the loop guard is lost.
  }
  window.location.reload();
  return true;
}
