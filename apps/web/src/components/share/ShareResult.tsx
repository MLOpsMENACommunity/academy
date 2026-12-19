'use client';

import { linkedInShareUrl, sharePath, type ShareCardDto, type ShareKind } from '@academy/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { absoluteUrl } from '@/lib/site';

/**
 * "Share on LinkedIn" for a passed quiz or a finished game. Nothing is public until the student
 * presses it: then the result gets its own page (with a picture LinkedIn shows), LinkedIn's share
 * box opens, and a ready caption is copied to paste there. "Stop sharing" takes the page down.
 */
export function ShareResult({
  kind,
  sourceId,
  caption,
  tone = 'dark',
}: {
  kind: ShareKind;
  sourceId: string;
  /** Suggested post text (the link is added after it). */
  caption: string;
  tone?: 'dark' | 'light';
}) {
  const { locale, t } = useI18n();
  const [card, setCard] = useState<ShareCardDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = card ? absoluteUrl(sharePath(locale, card.id)) : '';

  const make = async (): Promise<ShareCardDto | null> => {
    if (card) return card;
    setBusy(true);
    setError(null);
    try {
      const c = await api<ShareCardDto>('/share-cards', {
        method: 'POST',
        json: { kind, sourceId },
      });
      setCard(c);
      return c;
    } catch (err) {
      setError(errorMessage(err, t));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const linkedIn = async () => {
    // Open the window inside the click (pop-up blockers), then point it at LinkedIn.
    const tab = window.open('', '_blank');
    const c = await make();
    if (!c) {
      tab?.close();
      return;
    }
    const link = absoluteUrl(sharePath(locale, c.id));
    try {
      await navigator.clipboard?.writeText(`${caption}\n\n${link}`);
      setNote(t('share.captionCopied'));
    } catch {
      setNote(null);
    }
    if (tab) tab.location.href = linkedInShareUrl(link);
    else window.location.href = linkedInShareUrl(link);
  };

  const copy = async () => {
    const c = await make();
    if (!c) return;
    await navigator.clipboard
      ?.writeText(absoluteUrl(sharePath(locale, c.id)))
      .catch(() => undefined);
    setNote(t('share.linkCopied'));
  };

  const stop = async () => {
    if (!card) return;
    setBusy(true);
    try {
      await api(`/share-cards/${encodeURIComponent(card.id)}`, { method: 'DELETE' });
      setCard(null);
      setNote(t('share.stopped'));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const soft = tone === 'dark' ? 'text-soft' : 'text-muted';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => void linkedIn()}
          disabled={busy}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#0a66c2] px-5 font-semibold text-white shadow-md transition hover:bg-[#004182] disabled:opacity-70"
        >
          <LinkedInMark /> {t('share.linkedin')}
        </button>
        <Button size="lg" variant="secondary" onClick={() => void copy()} disabled={busy}>
          🔗 {t('share.copyLink')}
        </Button>
      </div>
      <p role="status" className={`text-center text-sm ${soft}`}>
        {note ?? t('share.hint')}
      </p>
      {card && (
        <p className={`text-center text-sm ${soft}`}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="underline">
            {t('share.seePage')}
          </a>
          {' · '}
          <button type="button" onClick={() => void stop()} className="underline">
            {t('share.stop')}
          </button>
        </p>
      )}
      {error && <p className="text-center text-sm text-[#ff8a8a]">{error}</p>}
    </div>
  );
}

function LinkedInMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}
