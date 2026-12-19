'use client';

import type { AcademyBoardDto, AcademyBoardScope } from '@academy/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { CheckboxField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';

const MEDALS = ['🥇', '🥈', '🥉'];

/**
 * /leaderboard: the academy-wide board, course points from every course added up, this
 * month (Cairo) or all time. Names only students who chose to be shown; each student sees,
 * privately, where they stand.
 */
export function AcademyBoard() {
  return <RequireAuth>{() => <Board />}</RequireAuth>;
}

function Board() {
  const { locale, t } = useI18n();
  const [scope, setScope] = useState<AcademyBoardScope>('month');
  const [data, setData] = useState<AcademyBoardDto | null>(null);
  const [error, setError] = useState<'off' | 'generic' | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const latest = useRef(0);
  const nf = new Intl.NumberFormat(locale);

  const load = useCallback(() => {
    const id = ++latest.current;
    api<AcademyBoardDto>(`/leaderboard?scope=${scope}`)
      .then((d) => {
        if (id !== latest.current) return;
        setData(d);
        setError(null);
      })
      .catch(
        (e) =>
          id === latest.current &&
          setError(e instanceof ApiError && e.code === 'ACADEMY_BOARD_OFF' ? 'off' : 'generic'),
      );
  }, [scope]);
  useEffect(load, [load]);

  const toggle = async (show: boolean) => {
    setSaving(true);
    setMsg(null);
    setData((d) => (d ? { ...d, me: { ...d.me, show } } : d));
    try {
      await api('/leaderboard/opt-in', { method: 'PUT', json: { show } });
      setMsg({ ok: true, text: t(show ? 'academyBoard.shown' : 'academyBoard.hidden') });
      load();
    } catch {
      setData((d) => (d ? { ...d, me: { ...d.me, show: !show } } : d));
      setMsg({ ok: false, text: t('errors.generic') });
    } finally {
      setSaving(false);
    }
  };

  const monthName = data?.month
    ? new Intl.DateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
        timeZone: 'Africa/Cairo',
      }).format(new Date(data.month.start))
    : null;
  const top = data?.rows.slice(0, 3) ?? [];
  const rest = data?.rows.slice(3) ?? [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 py-8">
      <header className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl">{t('academyBoard.title')}</h1>
          <p className="mt-2 text-body">{t('academyBoard.intro')}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- small decorative sticker */}
        <img
          src="/stickers/t4-happy-mlops-engineer.webp"
          alt=""
          width={88}
          height={88}
          className="hidden shrink-0 sm:block"
        />
      </header>

      {error === 'off' ? (
        <Alert tone="info">{t('academyBoard.off')}</Alert>
      ) : error ? (
        <Alert tone="danger">{t('errors.generic')}</Alert>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label={t('academyBoard.view')}
              className="inline-flex rounded-lg border border-line-button p-0.5"
            >
              {(['month', 'all'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={scope === s}
                  onClick={() => setScope(s)}
                  className={`min-h-10 rounded-md px-3 text-sm font-medium ${scope === s ? 'bg-primary-soft text-primary' : 'text-muted hover:text-fg'}`}
                >
                  {t(s === 'month' ? 'academyBoard.thisMonth' : 'academyBoard.allTime')}
                </button>
              ))}
            </div>
            {monthName && scope === 'month' && (
              <span className="text-sm text-muted">{monthName}</span>
            )}
          </div>

          {!data ? (
            <p className="text-muted">{t('common.loading')}</p>
          ) : data.rows.length === 0 ? (
            <p className="rounded-xl border border-line p-6 text-center text-muted">
              {t('academyBoard.empty')}
            </p>
          ) : (
            <>
              <ol aria-label={t('academyBoard.top')} className="grid gap-3 sm:grid-cols-3">
                {top.map((r, i) => (
                  <li
                    key={i}
                    aria-current={r.me ? 'true' : undefined}
                    className={`flex flex-col items-center gap-1 rounded-2xl border p-4 text-center ${r.rank === 1 ? 'border-cta bg-cta/10 sm:order-2 sm:-mt-3' : i === 1 ? 'border-line bg-card sm:order-1' : 'border-line bg-card sm:order-3'} ${r.me ? 'ring-2 ring-primary' : ''}`}
                  >
                    <span aria-hidden="true" className="text-4xl">
                      {MEDALS[r.rank - 1] ?? '🏅'}
                    </span>
                    <span className="sr-only">
                      {t('leaderboard.rank')} {r.rank}
                    </span>
                    <bdi className="max-w-full truncate text-lg font-semibold text-fg">
                      {r.name}
                    </bdi>
                    {r.me && <span className="text-xs text-primary">{t('leaderboard.you')}</span>}
                    <span className="font-semibold tabular-nums text-fg">
                      {t('points.total', { count: r.points })}
                    </span>
                    <span className="text-xs text-muted">
                      {t('academyBoard.courses', { count: r.courses })}
                    </span>
                  </li>
                ))}
              </ol>
              {rest.length > 0 && (
                <ol
                  start={4}
                  aria-label={t('academyBoard.rest')}
                  className="flex flex-col divide-y divide-line-soft overflow-hidden rounded-xl border border-line bg-card"
                >
                  {rest.map((r, i) => (
                    <li
                      key={i}
                      aria-current={r.me ? 'true' : undefined}
                      className={`flex min-h-12 items-center gap-3 px-4 py-2.5 ${r.me ? 'bg-primary-soft' : ''}`}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted-bg text-sm font-semibold text-body">
                        <span className="sr-only">{t('leaderboard.rank')} </span>
                        {nf.format(r.rank)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-fg">
                          <bdi>{r.name}</bdi>
                          {r.me && (
                            <span className="ms-2 text-xs font-normal text-primary">
                              {t('leaderboard.you')}
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-muted">
                          {t('academyBoard.courses', { count: r.courses })}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-fg">
                        {t('points.total', { count: r.points })}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}

          {data && (
            <p
              className="rounded-lg bg-muted-bg px-4 py-3 text-sm text-body"
              data-testid="my-academy-rank"
            >
              {data.me.points <= 0
                ? t('academyBoard.meNoPoints')
                : data.me.show
                  ? t('academyBoard.meRank', { rank: data.me.rank ?? '–', count: data.me.points })
                  : t('academyBoard.meHidden', {
                      rank: data.me.rank ?? '–',
                      count: data.me.points,
                    })}
            </p>
          )}

          {data && (
            <div>
              <CheckboxField
                label={t('academyBoard.optIn')}
                hint={t('academyBoard.optInHint')}
                checked={data.me.show}
                onChange={(v) => !saving && void toggle(v)}
              />
              <p
                role="status"
                className={`ms-8 text-xs ${msg?.ok ? 'text-success' : 'text-danger'}`}
              >
                {msg?.text}
              </p>
            </div>
          )}
          {data && (
            <p className="text-xs text-muted">
              {t('academyBoard.participants', { count: data.participants })}
            </p>
          )}
        </>
      )}
    </div>
  );
}
