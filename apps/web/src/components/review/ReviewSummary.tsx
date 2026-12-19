'use client';

import type { ReviewDto } from '@academy/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';

/** Dashboard: how many questions are waiting in the student's review cards (hidden when none). */
export function ReviewSummary({ className = '' }: { className?: string }) {
  const { locale, t } = useI18n();
  const [data, setData] = useState<ReviewDto | null>(null);
  useEffect(() => {
    api<ReviewDto>('/me/review')
      .then(setData)
      .catch(() => setData(null));
  }, []);
  if (!data || data.total === 0) return null;
  const top = data.cards.slice(0, 3);
  return (
    <section aria-labelledby="dash-review" className={`${className} flex flex-col gap-2 p-5`}>
      <h2 id="dash-review" className="text-[0.8125rem] font-medium text-muted">
        {t('review.title')}
      </h2>
      <p className="text-fg">{t('review.count', { count: data.total, topics: data.cards.length })}</p>
      <ul className="flex flex-wrap gap-1.5">
        {top.map((c) => (
          <li key={`${c.course.slug}-${c.topic ?? ''}`} className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-fg" dir="auto">
            {c.topic ?? t('review.general')} · {c.total}
          </li>
        ))}
      </ul>
      <Link href={`/${locale}/profile?tab=review`} className="inline-flex min-h-11 items-center gap-1.5 self-start font-medium text-primary hover:underline">
        {t('review.open')}
      </Link>
    </section>
  );
}
