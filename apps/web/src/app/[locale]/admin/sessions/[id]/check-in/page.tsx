'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { AdminEvent } from '@/components/admin/EventForm';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

interface CheckInLink {
  url: string | null;
  code: string | null;
  slug: string;
}

/** The venue QR: large, printable, with the code and Rotate / Close. */
export default function CheckInQr() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<AdminEvent | null>(null);
  const [link, setLink] = useState<CheckInLink | null>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [e, l] = await Promise.all([api<AdminEvent>(`/admin/events/${id}`), api<CheckInLink>(`/admin/community-events/${id}/check-in`)]);
    setEvent(e);
    setLink(l);
    // The SVG comes from our own API (qrcode-generator): safe to inline.
    setSvg(l.url ? await api<string>(`/admin/community-events/${id}/check-in-qr.svg`, { headers: { Accept: 'image/svg+xml' } }) : null);
  }, [id]);

  useEffect(() => {
    load().catch((err) => setError(t(err instanceof ApiError && err.status === 404 ? 'errors.notFound' : 'errors.generic')));
  }, [load, t]);

  async function run(method: 'POST' | 'DELETE', confirmKey: string) {
    if (confirmKey && !window.confirm(t(confirmKey))) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/community-events/${id}/check-in-code`, { method });
      await load();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  const title = event ? (locale === 'ar' && event.titleAr) || event.titleEn : '';

  return (
    <div>
      <Link href={`/${locale}/admin/sessions/${id}`} className="inline-flex min-h-11 items-center text-sm text-muted hover:underline print:hidden">
        <span aria-hidden className="inline-block rtl:rotate-180">←</span> {title || t('admin.sessions.title')}
      </Link>
      <h1 className="mt-1 text-3xl print:hidden">{t('events.admin.checkInQr')}</h1>
      {error && (
        <Alert tone="danger" className="mt-4">
          {error}
        </Alert>
      )}
      {event && !event.inEvents && (
        <Alert tone="warning" className="mt-4">
          {t('events.admin.notInEvents')}
        </Alert>
      )}
      {link && (
        <div className="mt-6 flex flex-col items-center gap-4 rounded-card border border-line bg-white p-6 text-center text-black sm:p-10">
          <p className="text-2xl font-semibold">{title}</p>
          {svg ? (
            <>
              <p className="text-lg">{t('events.admin.scanToCheckIn')}</p>
              {/* Our own API's SVG (generated from the link, no user input). */}
              <div className="w-full max-w-[28rem] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
              <p className="font-mono text-3xl tracking-[0.2em]" dir="ltr">
                {link.code}
              </p>
              <p className="max-w-full text-sm break-all" dir="ltr">
                {link.url}
              </p>
            </>
          ) : (
            <p className="text-lg">{t('events.admin.checkInClosed')}</p>
          )}
        </div>
      )}
      {link && (
        <div className="mt-5 flex flex-wrap gap-2 print:hidden">
          <Button onClick={() => run('POST', link.code ? 'events.admin.rotateConfirm' : '')} loading={busy}>
            {link.code ? t('events.admin.rotate') : t('events.admin.generate')}
          </Button>
          {link.code && (
            <>
              <Button variant="secondary" onClick={() => window.print()}>
                {t('events.admin.print')}
              </Button>
              <Button variant="danger" onClick={() => run('DELETE', 'events.admin.closeConfirm')} disabled={busy}>
                {t('events.admin.close')}
              </Button>
            </>
          )}
        </div>
      )}
      <p className="mt-4 max-w-2xl text-sm text-muted print:hidden">{t('events.admin.windowNote')}</p>
    </div>
  );
}
