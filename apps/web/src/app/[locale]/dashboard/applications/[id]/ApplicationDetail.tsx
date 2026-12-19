'use client';

import { answerDetail, applicationStatusLabels, canSelfWithdraw, type AnswerValue, type MyApplicationDetailDto } from '@academy/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { StatusBadge } from '@/components/applications/StatusBadge';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { invalidateCourseStatus } from '@/components/course/ApplyCta';
import { PaymentSection } from '@/components/payments/PaymentSection';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDate, formatDateTime } from '@/lib/format';

const PAYMENT_STATUSES_SHOWN: string[] = ['AWAITING_PAYMENT', 'PAYMENT_SUBMITTED', 'PAYMENT_REJECTED', 'ENROLLED'];

export function ApplicationDetail() {
  return <RequireAuth>{() => <Inner />}</RequireAuth>;
}

function Inner() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [app, setApp] = useState<MyApplicationDetailDto | null>(null);
  const [error, setError] = useState<'notFound' | 'generic' | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<MyApplicationDetailDto>(`/me/applications/${id}`)
      .then(setApp)
      .catch((err: unknown) => setError(err instanceof ApiError && err.status === 404 ? 'notFound' : 'generic'));
  }, [id]);
  useEffect(load, [load]);

  if (error) {
    return (
      <Container className="py-12">
        <Alert tone="danger">{error === 'notFound' ? t('errors.notFoundTitle') : t('errors.generic')}</Alert>
      </Container>
    );
  }
  if (!app) return <PageSpinner />;

  const title = locale === 'ar' ? app.course.titleAr : app.course.titleEn;
  // Never on a paid course: the section isn't shown at all.
  const paid = app.course.type === 'PAID';
  const canWithdraw = canSelfWithdraw(app.status, app.course.type);

  const slug = app.course.slug;
  async function withdraw() {
    if (!window.confirm(t('applications.withdrawConfirm', { course: title }))) return;
    setWithdrawing(true);
    setWithdrawError(null);
    try {
      setApp(await api<MyApplicationDetailDto>(`/me/applications/${id}/withdraw`, { method: 'POST' }));
      // The course page reads the student's status client-side: drop the cached one.
      invalidateCourseStatus(slug);
    } catch (err) {
      setWithdrawError(errorMessage(err, t));
    } finally {
      setWithdrawing(false);
    }
  }
  const answerText = (
    v: AnswerValue | undefined,
    options: { value: string; labelEn: string; labelAr: string }[] | null,
    /** The description given with an option that asks for one. */
    detail: string | null = null,
  ) => {
    if (v === undefined || v === '') return '—';
    if (typeof v === 'boolean') return v ? t('apply.yes') : t('apply.no');
    const lbl = (x: string) => {
      const o = options?.find((o) => o.value === x);
      return o ? (locale === 'ar' ? o.labelAr : o.labelEn) : x;
    };
    if (Array.isArray(v)) return v.map(lbl).join(locale === 'ar' ? '، ' : ', ');
    return detail ? `${lbl(String(v))}: ${detail}` : lbl(String(v));
  };

  return (
    <Container className="max-w-3xl py-10">
      <Link href={`/${locale}/dashboard`} className="text-sm text-primary hover:underline">
        <span aria-hidden className="inline-block rtl:rotate-180">←</span> {t('applications.back')}
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{t('applications.title')}</p>
          <h1 className="text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-muted">{t('applications.submitted', { date: formatDate(app.createdAt, locale) })}</p>
        </div>
        <StatusBadge status={app.status} locale={locale} />
      </div>

      <section className="mt-6 rounded-card border border-line bg-card p-5" aria-live="polite">
        <p className="font-semibold text-fg">{t(`applications.next.${app.status}`)}</p>
        {app.rejectionReason && <p className="mt-2 text-sm text-muted">{t('applications.reason', { reason: app.rejectionReason })}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {app.enrolled && (
            <Link href={`/${locale}/learn/${app.course.slug}`} className={buttonClass('accent', 'md')}>
              {t('applications.goToCourse')}
            </Link>
          )}
          <Link href={`/${locale}/courses/${app.course.slug}`} className={buttonClass('secondary', 'md')}>
            {app.status === 'WITHDRAWN' ? t('applications.applyAgain') : t('applications.viewCourse')}
          </Link>
        </div>
      </section>

      {!paid && (canWithdraw || app.status === 'PAYMENT_SUBMITTED') && (
        <section className="mt-4 rounded-card border border-line bg-card p-5" aria-labelledby="withdraw-title">
          <h2 id="withdraw-title" className="text-base">
            {t('applications.withdraw')}
          </h2>
          {canWithdraw ? (
            <>
              <p className="mt-1 text-sm text-muted">{t('applications.withdrawHelp')}</p>
              {withdrawError && (
                <Alert tone="danger" className="mt-3">
                  {withdrawError}
                </Alert>
              )}
              <Button type="button" variant="secondary" className="mt-3" loading={withdrawing} onClick={withdraw}>
                {t('applications.withdraw')}
              </Button>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted">
              {t('applications.withdrawUnderReview')}{' '}
              <Link href={`/${locale}/refund-policy`} className="font-semibold underline">
                {t('footer.refund')}
              </Link>
            </p>
          )}
        </section>
      )}

      {app.course.type === 'PAID' && PAYMENT_STATUSES_SHOWN.includes(app.status) && (
        <PaymentSection app={app} onChanged={load} />
      )}

      <section className="mt-8" aria-labelledby="timeline">
        <h2 id="timeline" className="text-xl">
          {t('applications.timeline')}
        </h2>
        <ol className="mt-4 space-y-0 border-s-2 border-line ps-5">
          {app.history.map((h, i) => (
            <li key={i} className="relative pb-5 last:pb-0">
              <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-3 rounded-full border-2 border-white bg-primary" />
              <p className="font-semibold text-fg">{applicationStatusLabels[h.toStatus][locale]}</p>
              <p className="text-xs text-muted">{formatDateTime(h.createdAt, locale)}</p>
              {h.reason && <p className="mt-1 text-sm">{t('applications.reason', { reason: h.reason })}</p>}
            </li>
          ))}
        </ol>
      </section>

      {app.questions.length > 0 && (
        <section className="mt-8" aria-labelledby="answers">
          <h2 id="answers" className="text-xl">
            {t('applications.yourAnswers')}
          </h2>
          <dl className="mt-4 divide-y divide-line rounded-card border border-line bg-card">
            {app.questions.map((q) => (
              <div key={q.id} className="p-4">
                <dt className="text-sm font-semibold text-fg">{locale === 'ar' ? q.labelAr : q.labelEn}</dt>
                <dd className="mt-1 text-sm whitespace-pre-line">{answerText(app.answers[q.id], q.options, answerDetail(app.answers, q))}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </Container>
  );
}
