'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { OPEN_CONSENT, storeConsent } from '@/lib/analytics';

/**
 * Asks once whether Microsoft Clarity (heatmaps and anonymised recordings, which set cookies)
 * may run. Accept and Decline are equal buttons; the choice stays in this browser and can be
 * changed from "Cookie settings" in the footer. Umami needs no consent (no cookies).
 */
export function ConsentBanner({ initiallyOpen }: { initiallyOpen: boolean }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(initiallyOpen);

  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT, reopen);
  }, []);

  if (!open) return null;
  const choose = (consent: 'granted' | 'denied') => {
    storeConsent(consent);
    setOpen(false);
  };

  return (
    <section
      role="region"
      aria-label={t('consent.title')}
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-xl rounded-xl border border-line bg-card p-4 text-sm text-fg shadow-lg sm:inset-x-6 sm:p-5"
    >
      <p className="font-semibold">{t('consent.title')}</p>
      <p className="mt-1 text-body">
        {t('consent.body')}{' '}
        <Link href={`/${locale}/privacy#analytics`} className="underline hover:text-primary">
          {t('consent.learnMore')}
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => choose('granted')}>
          {t('consent.accept')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => choose('denied')}>
          {t('consent.decline')}
        </Button>
      </div>
    </section>
  );
}

/** Footer link that reopens the banner. Rendered only when Clarity is configured. */
export function CookieSettingsButton({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT))}>
      {t('consent.settings')}
    </button>
  );
}
