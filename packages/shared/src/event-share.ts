import type { Locale } from './enums';
/**
 * The "I attended …" share image of a community event: drawn in the attendee's browser from a
 * ready-made template, saved as a PNG behind an unguessable public link, and shared on LinkedIn.
 */

/** Share templates the web app can draw (LiveEvent.shareTemplate). Unknown ids fall back to the first. */
export const EVENT_SHARE_TEMPLATES = ['classic'] as const;
export type EventShareTemplate = (typeof EVENT_SHARE_TEMPLATES)[number];

export function eventShareTemplate(id: string | null | undefined): EventShareTemplate {
  return (EVENT_SHARE_TEMPLATES as readonly string[]).includes(id ?? '') ? (id as EventShareTemplate) : EVENT_SHARE_TEMPLATES[0];
}

/** Used when the event leaves LiveEvent.shareTextEn empty. */
export const EVENT_SHARE_DEFAULT_TEXT = 'I attended {event} with MLOps MENA';

/** The headline line of the image: the event's text (or the default) with every `{event}` replaced by its title. */
export function eventShareLine(template: string | null | undefined, eventTitle: string): string {
  const text = (template ?? '').trim() || EVENT_SHARE_DEFAULT_TEXT;
  const title = eventTitle.trim();
  return text.replace(/\{event\}/g, () => title).replace(/\s+/g, ' ').trim();
}

/** The landscape image (LinkedIn link preview size); the only size that is uploaded. */
export const EVENT_SHARE_LANDSCAPE = { width: 1200, height: 627 } as const;
/** The square image, downloaded only (for posting as a photo). */
export const EVENT_SHARE_SQUARE = { width: 1080, height: 1080 } as const;
/** Largest PNG the API accepts. */
export const EVENT_SHARE_MAX_BYTES = 2 * 1024 * 1024;

/** A share card id: 22 base64url characters (16 random bytes). */
export const EVENT_SHARE_ID = /^[A-Za-z0-9_-]{22}$/;
export const isEventShareId = (id: string): boolean => EVENT_SHARE_ID.test(id);

/** The public page of a share card. */
export const eventSharePath = (locale: Locale, id: string) => `/${locale}/events/share/${id}`;
/** The card's PNG, served publicly by the API. */
export const eventShareImagePath = (id: string) => `/api/event-share/cards/${id}/image.png`;

/** LinkedIn's share dialog for a link: posts on the signed-in member's own account. */
export const linkedInShareUrl = (url: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;

/** What the signed-in attendee's browser needs to draw their image. */
export type EventShareInfoDto =
  | { attending: false }
  | {
      attending: true;
      template: EventShareTemplate;
      event: {
        slug: string;
        titleEn: string;
        startsAt: string;
        mode: string;
        venueEn: string;
        city: string;
        partnerName: string;
        /** Same-origin URL of the event's custom background, or null for the template's own. */
        backgroundUrl: string | null;
      };
      /** The line, `{event}` already replaced. */
      line: string;
      attendee: { name: string; headline: string; hasPhoto: boolean };
      /** Their saved card, if any. */
      card: { id: string; updatedAt: string } | null;
    };

/** The public share page's data. */
export interface PublicEventShareDto {
  id: string;
  name: string;
  headline: string;
  event: { slug: string; titleEn: string; titleAr: string; startsAt: string; city: string; partnerName: string };
  line: string;
  /** Changes when the image is re-rendered (cache-busting query for og:image). */
  version: string;
}
