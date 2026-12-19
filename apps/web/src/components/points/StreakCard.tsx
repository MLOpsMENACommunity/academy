'use client';

import type { StreakDayDto, StreakDto } from '@academy/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';

const dayStyle: Record<StreakDayDto['state'], string> = {
  done: 'border-primary bg-primary text-white',
  frozen: 'border-info bg-info-soft text-info',
  missed: 'border-line bg-card text-muted',
  today: 'border-dashed border-primary bg-card text-primary',
};
const dayMark: Record<StreakDayDto['state'], string> = { done: '✓', frozen: '❄', missed: '', today: '' };

/** Dashboard: the learning streak (FEATURES.md 8.2), the last 7 days and whether this week's freeze is still free. */
export function StreakCard({ className = '' }: { className?: string }) {
  const { locale, t } = useI18n();
  const [data, setData] = useState<StreakDto | null>(null);
  useEffect(() => {
    api<StreakDto>('/me/streak', { cache: 'no-store' }).then(setData).catch(() => setData(null));
  }, []);
  if (!data) return null;
  const weekday = (day: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
  const status = data.current === 0 ? t('streak.start') : data.todayDone ? t('streak.doneToday') : t('streak.keepItUp');
  return (
    <section aria-labelledby="streak-title" className={`flex flex-col gap-3 p-5 ${className}`} data-testid="streak-card">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="streak-title" className="text-[0.8125rem] font-medium text-muted">
          {t('streak.title')}
        </h2>
        <p className="text-2xl font-semibold text-fg" data-testid="streak-current">
          <span aria-hidden="true">🔥 </span>
          {t('streak.days', { count: data.current })}
        </p>
      </div>
      <p className="text-sm text-body">{status}</p>
      <ol aria-label={t('streak.lastWeek')} className="grid grid-cols-7 gap-1.5">
        {data.week.map((d) => (
          <li key={d.day} className="flex flex-col items-center gap-1">
            <span
              className={`grid size-8 place-items-center rounded-full border text-sm font-semibold ${dayStyle[d.state]}`}
              title={t(`streak.state.${d.state}`)}
            >
              <span aria-hidden="true">{dayMark[d.state]}</span>
              <span className="sr-only">{t(`streak.state.${d.state}`)}</span>
            </span>
            <span className="text-[0.6875rem] text-muted">{weekday(d.day)}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted">
        {data.freezeAvailable ? t('streak.freezeReady') : t('streak.freezeUsed')}
        {data.nextMilestone ? ` ${t('streak.next', { count: data.nextMilestone })}` : ''}
      </p>
    </section>
  );
}
