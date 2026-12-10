'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Progress } from '@/components/ui/Progress';
import { useI18n } from '@/i18n/client';

const DISMISSED_KEY = 'academy.profileNudgeDismissed';

/**
 * The friendly "Complete your profile" card (the light sign-up never forces onboarding).
 * Dismissed for the rest of the browser session; it comes back in the next one while the
 * profile is still incomplete. A nudge, never a gate: only applying to a course checks the profile.
 */
export function ProfileNudge({
  completeness,
  /** Where "Continue" goes: onboarding from the dashboard; hidden on the profile page itself. */
  continueHref,
  className = '',
}: {
  completeness: number;
  continueHref?: string;
  className?: string;
}) {
  const { t } = useI18n();
  // Hidden until read from sessionStorage, so a dismissed card never flashes on load.
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem(DISMISSED_KEY) === '1');
    } catch {
      setDismissed(false);
    }
  }, []);
  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Private mode without storage: hidden for this page view only.
    }
  };

  return (
    <section aria-labelledby="profile-nudge" className={`flex flex-col gap-3 rounded-xl border border-info/15 bg-info-soft p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="profile-nudge" className="text-base text-fg">
          {t('profileNudge.title')}
        </h2>
        <button
          type="button"
          onClick={dismiss}
          className="-m-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted hover:text-fg"
          aria-label={t('profileNudge.dismiss')}
        >
          <span aria-hidden>×</span>
        </button>
      </div>
      <p className="text-sm text-muted">{t('profileNudge.body')}</p>
      <Progress value={completeness} label={t('profile.completeness', { percent: completeness })} />
      {continueHref && (
        <Link href={continueHref} className="self-start font-semibold text-primary underline">
          {t('profileNudge.cta')}
        </Link>
      )}
    </section>
  );
}
