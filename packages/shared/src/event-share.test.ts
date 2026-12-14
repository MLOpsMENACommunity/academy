import { describe, expect, it } from 'vitest';
import { EVENT_SHARE_DEFAULT_TEXT, eventShareLine, eventSharePath, eventShareTemplate, isEventShareId, linkedInShareUrl } from './event-share';

describe('eventShareLine', () => {
  it('replaces {event} with the event title', () => {
    expect(eventShareLine('I attended {event} with MLOps MENA', 'GDG Assiut')).toBe('I attended GDG Assiut with MLOps MENA');
  });

  it('uses the default text when the event has none', () => {
    expect(EVENT_SHARE_DEFAULT_TEXT).toContain('{event}');
    expect(eventShareLine('', 'GDG Assiut')).toBe('I attended GDG Assiut with MLOps MENA');
    expect(eventShareLine('   ', 'GDG Assiut')).toBe('I attended GDG Assiut with MLOps MENA');
    expect(eventShareLine(null, 'GDG Assiut')).toBe('I attended GDG Assiut with MLOps MENA');
  });

  it('replaces every {event}, keeps text without one, and never interprets $ in titles', () => {
    expect(eventShareLine('{event}! See you at {event}', 'X')).toBe('X! See you at X');
    expect(eventShareLine('Proud to be there', 'X')).toBe('Proud to be there');
    expect(eventShareLine('At {event}', 'Save $& now')).toBe('At Save $& now');
  });

  it('collapses whitespace', () => {
    expect(eventShareLine('  I attended   {event} ', ' GDG  Assiut ')).toBe('I attended GDG Assiut');
  });
});

describe('share helpers', () => {
  it('falls back to the classic template', () => {
    expect(eventShareTemplate('classic')).toBe('classic');
    expect(eventShareTemplate('neon')).toBe('classic');
    expect(eventShareTemplate(null)).toBe('classic');
  });

  it('accepts only 22-character base64url ids', () => {
    expect(isEventShareId('AbCdEfGhIjKlMnOpQrSt_-')).toBe(true);
    expect(isEventShareId('short')).toBe(false);
    expect(isEventShareId('AbCdEfGhIjKlMnOpQrSt/=')).toBe(false);
    expect(isEventShareId('AbCdEfGhIjKlMnOpQrSt_-x')).toBe(false);
  });

  it('builds the page path and the LinkedIn share link', () => {
    expect(eventSharePath('ar', 'id1')).toBe('/ar/events/share/id1');
    expect(linkedInShareUrl('https://academy.mlopsmena.com/en/events/share/a?b=1')).toBe(
      'https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Facademy.mlopsmena.com%2Fen%2Fevents%2Fshare%2Fa%3Fb%3D1',
    );
  });
});
