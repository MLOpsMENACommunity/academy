'use client';

import { normalizeSitePath, type SiteClickInput, type SiteCollectInput, type SiteViewEnd, type SiteViewInput } from '@academy/shared';
import { anonymousId } from '@/lib/funnel';

/**
 * First-party site analytics, browser side (rules in @academy/shared site-analytics.ts): one page
 * view per route, its visible time and deepest scroll, and click positions, sent in small batches
 * to /api/analytics/collect. No cookie; never what is typed. Off when the browser asks not to be
 * tracked (Do Not Track or Global Privacy Control), and while an admin is looking at a heatmap.
 */

const SESSION_KEY = 'academy_sid';
const SESSION_IDLE_MS = 30 * 60_000;
const FLUSH_MS = 10_000;
export const HEATMAP_HASH = '#academy-heatmap';

interface CurrentView {
  id: string;
  visibleMs: number;
  visibleSince: number | null;
  scrollPct: number;
}

const queue: { views: SiteViewInput[]; ends: SiteViewEnd[]; clicks: SiteClickInput[] } = { views: [], ends: [], clicks: [] };
let current: CurrentView | null = null;
let firstView = true;

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** One tab's visit: kept in sessionStorage, renewed after 30 minutes without activity. */
function sessionId(): string {
  const now = Date.now();
  try {
    const [id, last] = (sessionStorage.getItem(SESSION_KEY) ?? '').split('.');
    const keep = id && last && now - Number(last) < SESSION_IDLE_MS ? id : newId();
    sessionStorage.setItem(SESSION_KEY, `${keep}.${now}`);
    return keep;
  } catch {
    return (window as unknown as { __academySid?: string }).__academySid ??= newId();
  }
}

export function siteTrackingAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.doNotTrack === '1' || nav.globalPrivacyControl === true) return false;
  if (window.location.hash.startsWith(HEATMAP_HASH)) return false;
  return true;
}

function externalReferrerHost(): string | null {
  try {
    if (!document.referrer) return null;
    const host = new URL(document.referrer).hostname.toLowerCase();
    return host && host !== window.location.hostname ? host.slice(0, 120) : null;
  } catch {
    return null;
  }
}

function scrollPctNow(): number {
  const doc = document.documentElement;
  const height = Math.max(doc.scrollHeight, 1);
  return Math.min(100, Math.round(((window.scrollY + window.innerHeight) / height) * 100));
}

function endOf(view: CurrentView): SiteViewEnd {
  const visible = view.visibleMs + (view.visibleSince !== null ? Date.now() - view.visibleSince : 0);
  return { id: view.id, scrollPct: view.scrollPct, durationMs: Math.min(7_200_000, Math.max(0, Math.round(visible))) };
}

/** Starts a view for the current URL (or none on an untracked page), ending the previous one. */
export function startView(): void {
  if (current) queue.ends.push(endOf(current));
  current = null;
  if (!siteTrackingAllowed() || !normalizeSitePath(window.location.pathname)) return;
  const params = new URLSearchParams(window.location.search);
  const view: SiteViewInput = {
    id: newId(),
    path: window.location.pathname,
    viewportWidth: Math.max(200, Math.min(10_000, Math.round(window.innerWidth))),
    referrerHost: firstView ? externalReferrerHost() : null,
    utmSource: params.get('utm_source'),
    utmMedium: params.get('utm_medium'),
    utmCampaign: params.get('utm_campaign'),
  };
  firstView = false;
  queue.views.push(view);
  current = { id: view.id, visibleMs: 0, visibleSince: document.visibilityState === 'visible' ? Date.now() : null, scrollPct: scrollPctNow() };
}

export function noteScroll(): void {
  if (current) current.scrollPct = Math.max(current.scrollPct, scrollPctNow());
}

export function noteVisibility(): void {
  if (!current) return;
  if (document.visibilityState === 'visible') current.visibleSince ??= Date.now();
  else if (current.visibleSince !== null) {
    current.visibleMs += Date.now() - current.visibleSince;
    current.visibleSince = null;
  }
}

const CLICKABLE = 'a,button,[role="button"],[role="tab"],[role="menuitem"],summary,label,input,select,textarea';
const LABELLED = new Set(['a', 'button', 'summary']);

export function noteClick(e: MouseEvent): void {
  if (!current || queue.clicks.length >= 200) return;
  const doc = document.documentElement;
  const width = Math.max(doc.scrollWidth, doc.clientWidth, 1);
  const target = e.target instanceof Element ? e.target : null;
  const el = target?.closest(CLICKABLE) ?? target;
  const tag = (el?.tagName ?? 'other').toLowerCase();
  let label: string | null = null;
  // Only the visible text of links and buttons, never fields; nothing that looks like an email.
  if (el && (LABELLED.has(tag) || el.getAttribute('role') === 'button' || el.getAttribute('role') === 'tab') && !el.closest('[data-analytics-private]')) {
    label = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
    if (label?.includes('@')) label = null;
  }
  queue.clicks.push({
    viewId: current.id,
    x: Math.max(0, Math.min(1000, Math.round((e.pageX / width) * 1000))),
    y: Math.max(0, Math.min(100_000, Math.round(e.pageY))),
    pageHeight: Math.max(1, Math.min(100_000, Math.round(doc.scrollHeight))),
    label,
    tag: tag.replace(/[^a-z0-9-]/g, '').slice(0, 12) || 'other',
  });
}

/** Sends what is queued. On the way out (`final`), the open view's time and scroll go too. */
export function flush(final = false): void {
  if (final && current) queue.ends.push(endOf(current));
  if (!queue.views.length && !queue.ends.length && !queue.clicks.length) return;
  const visitorId = anonymousId();
  if (!visitorId) return;
  const batch: SiteCollectInput = {
    visitorId,
    sessionId: sessionId(),
    views: queue.views.splice(0, 20),
    ends: queue.ends.splice(0, 40),
    clicks: queue.clicks.splice(0, 200),
  };
  const body = JSON.stringify(batch);
  try {
    if (navigator.sendBeacon?.('/api/analytics/collect', new Blob([body], { type: 'application/json' }))) return;
  } catch {
    // fall through
  }
  void fetch('/api/analytics/collect', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true, credentials: 'same-origin' }).catch(
    () => undefined,
  );
}

export const SITE_FLUSH_MS = FLUSH_MS;
