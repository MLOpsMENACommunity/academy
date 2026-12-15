'use client';

import {
  PLACEMENT_DOMAIN_INFO,
  PLACEMENT_RETAKE_DAYS,
  PLACEMENT_TIME_LIMIT_MIN,
  placementLevelKey,
  placementLevelLabels,
  type PlacementAttemptDto,
  type PlacementDomain,
  type PlacementDomainStatusDto,
  type PlacementHomeDto,
} from '@academy/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClass } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { placementError } from './placement-error';

/** /placement: how the test works, then a card per topic (start, continue, last result). */
export function PlacementHome() {
  return <RequireAuth>{() => <Inner />}</RequireAuth>;
}

function Inner() {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [home, setHome] = useState<PlacementHomeDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<PlacementDomain | null>(null);

  useEffect(() => {
    api<PlacementHomeDto>('/placement')
      .then(setHome)
      .catch((err) => setError(placementError(err, t)));
  }, [t]);

  async function start(domain: PlacementDomain) {
    setBusy(domain);
    setError(null);
    try {
      const a = await api<PlacementAttemptDto>(`/placement/${domain}/start`, { method: 'POST' });
      const id = a.status === 'IN_PROGRESS' ? a.step.attemptId : a.result.attemptId;
      router.push(`/${locale}/placement/${id}`);
    } catch (err) {
      setError(placementError(err, t));
      setBusy(null);
    }
  }

  const how = (k: string, v?: Record<string, string | number>) => t(`placement.how.${k}`, v);
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="how" className="rounded-xl border border-line bg-card p-5 sm:p-6">
        <h2 id="how" className="text-lg">
          {how('title')}
        </h2>
        <ul className="mt-3 list-disc space-y-2 ps-5 text-[0.9375rem] leading-relaxed text-body">
          <li>{how('adaptive')}</li>
          <li>{how('confidence')}</li>
          <li>{how('rules', { minutes: PLACEMENT_TIME_LIMIT_MIN, days: PLACEMENT_RETAKE_DAYS })}</li>
          <li>{how('english')}</li>
        </ul>
        <p className="mt-3 text-sm text-muted">
          {t('placement.noProfileRating')}{' '}
          <Link href={`/${locale}/profile`} className="underline">
            {t('nav.profile')}
          </Link>
        </p>
      </section>
      {error && <Alert tone="danger">{error}</Alert>}
      {!home && !error && <PageSpinner />}
      {home && (
        <section aria-labelledby="domains">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="domains" className="text-xl">
              {t('placement.domains')}
            </h2>
            {home.domains.some((d) => d.last) && (
              <Link href={`/${locale}/my-roadmap`} className={buttonClass('primary', 'sm')}>
                {t('myRoadmap.buildRoadmap')}
              </Link>
            )}
          </div>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...home.domains]
              .sort((a, b) => Number(b.ready) - Number(a.ready))
              .map((d) => (
                <li key={d.domain}>
                  <DomainCard d={d} busy={busy === d.domain} disabled={busy !== null} onStart={() => start(d.domain)} />
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function DomainCard({ d, busy, disabled, onStart }: { d: PlacementDomainStatusDto; busy: boolean; disabled: boolean; onStart: () => void }) {
  const { locale, t } = useI18n();
  const info = PLACEMENT_DOMAIN_INFO[d.domain];
  const level = d.last ? placementLevelLabels[placementLevelKey(d.last.level)][locale] : null;
  return (
    <article className={`flex h-full flex-col gap-3 rounded-xl border p-5 ${d.ready ? 'border-line bg-card' : 'border-line bg-muted-bg'}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold">{info.label[locale]}</h3>
        {!d.ready && <Badge>{t('placement.soon')}</Badge>}
        {d.last && <Badge tone="primary">{level}</Badge>}
      </div>
      <p className="text-sm text-muted" dir="ltr">
        {info.subtopics.slice(0, 4).join(' · ')}
      </p>
      {d.last && <p className="text-sm text-body">{t('placement.lastResult', { level: level!, score: d.last.score })}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {/* An unfinished attempt can always be finished, even if the domain closed meanwhile. */}
        {d.inProgressId && (
          <Link href={`/${locale}/placement/${d.inProgressId}`} className={buttonClass('primary', 'sm')}>
            {t('placement.resume')}
          </Link>
        )}
        {d.ready && !d.inProgressId && !d.retakeAt && (
          <Button size="sm" onClick={onStart} loading={busy} disabled={disabled}>
            {t('placement.start')}
          </Button>
        )}
        {d.last && (
          <Link href={`/${locale}/placement/${d.last.attemptId}`} className={buttonClass('secondary', 'sm')}>
            {t('placement.seeResult')}
          </Link>
        )}
      </div>
      {d.ready && !d.inProgressId && d.retakeAt && <p className="text-sm text-muted">{t('placement.retakeOn', { date: formatDate(d.retakeAt, locale) })}</p>}
    </article>
  );
}
