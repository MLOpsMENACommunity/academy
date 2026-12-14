'use client';

import { eventSharePath, linkedInShareUrl, type EventShareInfoDto, type Locale } from '@academy/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { api } from '@/lib/api';
import { downloadBlob } from '@/lib/download';
import { cardDate, cardPlace } from '@/lib/share-card';
import { SHARE_COPY } from './share/copy';
import { cardBlob, drawCard, loadCardFonts, loadImage, loadLogo, type CardAssets, type CardData, type CardFormat } from './share/draw';

type Attending = Extract<EventShareInfoDto, { attending: true }>;

function cardData(info: Attending): CardData {
  return {
    line: info.line,
    name: info.attendee.name,
    headline: info.attendee.headline,
    date: cardDate(info.event.startsAt),
    place: info.event.mode === 'ONLINE' ? 'Online' : cardPlace(info.event.venueEn, info.event.city),
    partner: info.event.partnerName,
  };
}

async function loadAssets(info: Attending): Promise<CardAssets> {
  const photo = info.attendee.hasPhoto
    ? api<Blob>(`/event-share/events/${info.event.slug}/me/photo`, { headers: { Accept: 'application/octet-stream' } })
        .then(async (blob) => {
          const url = URL.createObjectURL(blob);
          try {
            return await loadImage(url);
          } finally {
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        })
        .catch(() => null)
    : Promise.resolve(null);
  const background = info.event.backgroundUrl ? loadImage(info.event.backgroundUrl).catch(() => null) : Promise.resolve(null);
  const [p, logo, bg] = await Promise.all([photo, loadLogo(), background, loadCardFonts()]);
  return { photo: p, logo, background: bg };
}

/**
 * "I attended …" share image on an event page: renders nothing unless the signed-in user
 * attended this event. Draws the event's template in the browser, downloads it (square and
 * landscape), and shares it on LinkedIn: the landscape PNG is saved behind a public page whose
 * link preview is the image, and LinkedIn's share dialog opens on the attendee's own account.
 */
export default function EventSharePanel(props: { slug: string; locale: Locale }) {
  const { slug, locale } = props;
  const c = SHARE_COPY[locale];
  const { user, loading } = useAuth();
  const [info, setInfo] = useState<Attending | null>(null);
  const [assets, setAssets] = useState<CardAssets | null>(null);
  const [format, setFormat] = useState<CardFormat>('landscape');
  const [busy, setBusy] = useState<'share' | 'delete' | null>(null);
  const [message, setMessage] = useState<{ tone: 'danger' | 'success' | 'info'; text: string; href?: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (loading || !user) return;
    let live = true;
    api<EventShareInfoDto>(`/event-share/events/${encodeURIComponent(slug)}/me`)
      .then(async (r) => {
        if (!live || !r.attending) return;
        setInfo(r);
        const a = await loadAssets(r);
        if (live) setAssets(a);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug, user, loading]);

  useEffect(() => {
    if (info && assets && canvasRef.current) drawCard(canvasRef.current, format, cardData(info), assets);
  }, [info, assets, format]);

  const download = useCallback(
    async (f: CardFormat) => {
      if (!info || !assets) return;
      try {
        downloadBlob(await cardBlob(f, cardData(info), assets), `mlops-mena-${info.event.slug}-${f}.png`);
      } catch {
        setMessage({ tone: 'danger', text: c.error });
      }
    },
    [info, assets, c.error],
  );

  const share = useCallback(async () => {
    if (!info || !assets) return;
    // Opened now, while the click still counts as the user's: after the upload, browsers would block it.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    setBusy('share');
    setMessage(null);
    try {
      const body = new FormData();
      body.append('file', await cardBlob('landscape', cardData(info), assets), 'share.png');
      const card = await api<{ id: string; updatedAt: string }>(`/event-share/events/${encodeURIComponent(info.event.slug)}/me/card`, { method: 'PUT', body });
      setInfo({ ...info, card });
      // The English page: the card and LinkedIn's preview are English.
      const url = linkedInShareUrl(`${window.location.origin}${eventSharePath('en', card.id)}`);
      if (tab) tab.location.href = url;
      else setMessage({ tone: 'info', text: c.popupBlocked, href: url });
    } catch {
      tab?.close();
      setMessage({ tone: 'danger', text: c.error });
    } finally {
      setBusy(null);
    }
  }, [info, assets, c.error, c.popupBlocked]);

  const remove = useCallback(async () => {
    if (!info?.card || !window.confirm(c.deleteConfirm)) return;
    setBusy('delete');
    setMessage(null);
    try {
      await api(`/event-share/events/${encodeURIComponent(info.event.slug)}/me/card`, { method: 'DELETE' });
      setInfo({ ...info, card: null });
      setMessage({ tone: 'success', text: c.deleted });
    } catch {
      setMessage({ tone: 'danger', text: c.error });
    } finally {
      setBusy(null);
    }
  }, [info, c.deleteConfirm, c.deleted, c.error]);

  if (!user || !info) return null;
  const ready = Boolean(assets);
  const pagePath = info.card ? eventSharePath(locale, info.card.id) : null;

  return (
    <section aria-labelledby="event-share-heading" className="flex flex-col gap-4 rounded-card border border-line bg-card p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="event-share-heading" className="text-xl font-semibold text-fg">
          {c.heading}
        </h2>
        <p className="text-body">{c.intro}</p>
      </div>

      <div role="radiogroup" aria-label={c.previewLabel} className="inline-flex w-fit rounded-lg border border-line-button p-0.5">
        {(['landscape', 'square'] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={format === f}
            onClick={() => setFormat(f)}
            className={`min-h-10 rounded-md px-4 text-sm font-medium transition-colors ${format === f ? 'bg-ink text-white' : 'text-fg hover:bg-hover-bg'}`}
          >
            {f === 'landscape' ? c.landscape : c.square}
          </button>
        ))}
      </div>

      <div className={`overflow-hidden rounded-xl border border-line bg-muted-bg ${format === 'square' ? 'max-w-md' : 'max-w-2xl'}`}>
        {ready ? (
          <canvas ref={canvasRef} role="img" aria-label={`${c.previewLabel}: ${info.line}, ${info.attendee.name}`} className="block h-auto w-full" />
        ) : (
          <div className={`w-full animate-pulse bg-muted-bg ${format === 'square' ? 'aspect-square' : 'aspect-[1200/627]'}`} />
        )}
      </div>

      {!info.attendee.hasPhoto && <p className="text-sm text-muted">{c.noPhoto}</p>}

      <div className="flex flex-wrap gap-2">
        <Button onClick={share} loading={busy === 'share'} disabled={!ready || busy !== null}>
          {busy === 'share' ? c.sharing : c.shareLinkedIn}
        </Button>
        <Button variant="secondary" onClick={() => download('square')} disabled={!ready}>
          {c.downloadSquare}
        </Button>
        <Button variant="secondary" onClick={() => download('landscape')} disabled={!ready}>
          {c.downloadLandscape}
        </Button>
      </div>
      <p className="text-sm text-muted">{c.tip}</p>

      {message && (
        <Alert tone={message.tone}>
          {message.text}{' '}
          {message.href && (
            <a href={message.href} target="_blank" rel="noopener noreferrer" className="font-medium underline">
              {c.openLinkedIn}
            </a>
          )}
        </Alert>
      )}

      {pagePath && (
        <div className="flex flex-col gap-2 border-t border-line pt-4 text-sm">
          <p>
            <span className="text-muted">{c.publicPage}: </span>
            <a href={pagePath} className="font-medium text-primary hover:underline" target="_blank" rel="noopener noreferrer" dir="ltr">
              {pagePath}
            </a>
          </p>
          <p className="text-muted">{c.publicPageNote}</p>
          <div>
            <Button variant="ghost" size="sm" onClick={remove} loading={busy === 'delete'} disabled={busy !== null} className="text-danger">
              {c.deletePage}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
