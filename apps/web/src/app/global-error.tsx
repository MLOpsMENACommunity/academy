'use client';

import type { Locale } from '@academy/shared';
import { useEffect, useState } from 'react';
import { isChunkLoadError, reloadOnce } from '@/lib/chunk-error';

// Outside the [locale] layout, so no i18n context: the three languages are here.
const text: Record<Locale, { title: string; body: string; reload: string }> = {
  en: {
    title: 'This page didn’t load',
    body: 'The site was just updated, or the connection dropped. Reload the page to get the latest version.',
    reload: 'Reload the page',
  },
  ar: {
    title: 'الصفحة لم تُحمَّل',
    body: 'ربما تم تحديث الموقع للتو أو انقطع الاتصال. أعد تحميل الصفحة للحصول على أحدث نسخة.',
    reload: 'إعادة تحميل الصفحة',
  },
  fr: {
    title: 'Cette page ne s’est pas chargée',
    body: 'Le site vient d’être mis à jour, ou la connexion a été coupée. Rechargez la page pour obtenir la dernière version.',
    reload: 'Recharger la page',
  },
};

function localeFromPath(): Locale {
  const first = window.location.pathname.split('/')[1];
  return first === 'ar' || first === 'fr' ? first : 'en';
}

/**
 * An error the [locale] error page can't catch (in the layout itself). Same rule: a stale tab's
 * missing chunk reloads once by itself; anything else gets a message and a reload button.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading, setReloading] = useState(() => isChunkLoadError(error));
  const [locale, setLocale] = useState<Locale>('en');
  useEffect(() => {
    console.error(error);
    setLocale(localeFromPath());
    if (isChunkLoadError(error) && !reloadOnce()) setReloading(false);
  }, [error]);
  const m = text[locale];
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <body className="grid min-h-screen place-items-center p-6 text-center">
        {!reloading && (
          <div>
            <h1 className="text-2xl font-semibold">{m.title}</h1>
            <p className="mt-2">{m.body}</p>
            <p className="mt-4">
              <button type="button" onClick={() => window.location.reload()} className="text-primary underline">
                {m.reload}
              </button>
            </p>
          </div>
        )}
      </body>
    </html>
  );
}
