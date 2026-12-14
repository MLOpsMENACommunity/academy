'use client';

import type { PlacementAttemptDto } from '@academy/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { placementError } from './placement-error';
import { PlacementResult } from './PlacementResult';
import { PlacementRunner } from './PlacementRunner';

/** /placement/[id]: the running test, or its result once finished. */
export function PlacementAttemptView() {
  return <RequireAuth>{() => <Inner />}</RequireAuth>;
}

function Inner() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [attempt, setAttempt] = useState<PlacementAttemptDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<PlacementAttemptDto>(`/placement/attempts/${encodeURIComponent(id)}`)
      .then((a) => {
        setAttempt(a);
        setError(null);
      })
      .catch((err) => setError(placementError(err, t)));
  }, [id, t]);
  useEffect(load, [load]);

  if (error)
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="danger">{error}</Alert>
        <Link href={`/${locale}/placement`} className="underline">
          {t('placement.back')}
        </Link>
      </div>
    );
  if (!attempt) return <PageSpinner />;
  if (attempt.status === 'DONE') return <PlacementResult result={attempt.result} />;
  return <PlacementRunner step={attempt.step} onChange={setAttempt} onReload={load} />;
}
