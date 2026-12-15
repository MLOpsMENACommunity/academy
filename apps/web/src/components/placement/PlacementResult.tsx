'use client';

import {
  PLACEMENT_DOMAIN_INFO,
  placementConfidenceLabels,
  placementLevelKey,
  placementLevelLabels,
  type PlacementConfidenceMatrix,
  type PlacementResultDto,
  type PlacementReviewItemDto,
  type SubtopicStatus,
} from '@academy/shared';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Badge, type Tone } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { formatDate } from '@/lib/format';

const STATUS_TONE: Record<SubtopicStatus, Tone> = { MISCONCEPTION: 'danger', GAP: 'warning', OK: 'info', STRONG: 'success' };
const MATRIX: { key: keyof PlacementConfidenceMatrix; tone: string }[] = [
  { key: 'knowRight', tone: 'border-success/40 bg-success-soft' },
  { key: 'sureWrong', tone: 'border-danger/40 bg-danger-soft' },
  { key: 'unsureRight', tone: 'border-info/40 bg-info-soft' },
  { key: 'unsureWrong', tone: 'border-warning/40 bg-warning-soft' },
];

/**
 * The result of one domain: the level, how it compares with the profile's self-rating, the
 * answers by confidence (sure-and-wrong = misconceptions), scores per subtopic and a review of
 * every question with its explanation.
 */
export function PlacementResult({ result }: { result: PlacementResultDto }) {
  const { locale, t } = useI18n();
  const r = (k: string, v?: Record<string, string | number>) => t(`placement.result.${k}`, v);
  const key = placementLevelKey(result.level);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const left = result.integrity.PAGE_LEFT_QUESTION ?? 0;
  const copy = result.integrity.COPY_QUESTION ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="placement-result" className="flex flex-col items-center gap-2 rounded-xl border border-primary/30 bg-primary-soft p-6 text-center sm:p-8">
        <h2 id="placement-result" ref={heading} tabIndex={-1} className="text-base font-medium text-body focus:outline-none">
          {r('title', { domain: PLACEMENT_DOMAIN_INFO[result.domain].label[locale] })}
        </h2>
        <p className="text-sm text-muted">{r('level')}</p>
        <p className="text-4xl font-bold text-fg">{placementLevelLabels[key][locale]}</p>
        <p className="max-w-md text-[0.9375rem] text-body">{r(`levelHelp.${key}`)}</p>
        <p className="text-sm text-muted">{r('score', { score: result.score, count: result.answered })}</p>
      </section>
      {result.timedOut && <Alert tone="warning">{r('timedOut')}</Alert>}

      <section aria-labelledby="calibration" className="rounded-xl border border-line bg-card p-5">
        <h2 id="calibration" className="text-lg">
          {r('calibrationTitle')}
        </h2>
        <p className="mt-2 text-[0.9375rem] text-body">
          {result.calibration && result.selfRating ? r(`calibration.${result.calibration}`, { rating: result.selfRating }) : r('noRating')}
        </p>
        <h3 className="mt-4 text-base">{r('matrixTitle')}</h3>
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MATRIX.map(({ key: k, tone }) => (
            <li key={k} className={`rounded-lg border p-3 ${tone}`}>
              <span className="block text-2xl font-bold text-fg tabular-nums">{result.matrix[k]}</span>
              <span className="text-sm text-body">{r(`matrix.${k}`)}</span>
            </li>
          ))}
        </ul>
      </section>

      {result.subtopics.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-line bg-card">
          <table className="w-full text-start text-[0.9375rem]">
            <caption className="px-4 pt-4 pb-2 text-start text-lg font-semibold text-fg sm:px-5">{r('subtopicsTitle')}</caption>
            <thead>
              <tr className="border-b border-line text-[0.8125rem] text-muted">
                <th scope="col" className="px-4 py-2 text-start font-medium sm:px-5">
                  {r('subtopic')}
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {r('right')}
                </th>
                <th scope="col" className="px-4 py-2 text-start font-medium sm:px-5">
                  {r('status')}
                </th>
              </tr>
            </thead>
            <tbody>
              {result.subtopics.map((s) => (
                <tr key={s.subtopic} className="border-b border-line last:border-0">
                  <th scope="row" dir="ltr" className="px-4 py-2.5 text-start font-medium sm:px-5">
                    {s.subtopic}
                  </th>
                  <td className="px-2 py-2.5 tabular-nums" dir="ltr">
                    {s.right}/{s.asked}
                  </td>
                  <td className="px-4 py-2.5 sm:px-5">
                    <Badge tone={STATUS_TONE[s.status]}>{r(`subtopicStatus.${s.status}`)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(left > 0 || copy > 0) && <Alert tone="warning">{r('integrity', { left, copy })}</Alert>}

      <section aria-labelledby="review" className="flex flex-col gap-3">
        <h2 id="review" className="text-lg">
          {r('reviewTitle')}
        </h2>
        <ol className="flex flex-col gap-3">
          {result.review.map((item, i) => (
            <li key={i}>
              <ReviewItem item={item} n={i + 1} />
            </li>
          ))}
        </ol>
      </section>

      <p className="text-sm text-muted">{r('retakeOn', { date: formatDate(result.retakeAt, locale) })}</p>
      <div className="flex flex-wrap gap-2">
        <Link href={`/${locale}/my-roadmap`} className={buttonClass('primary')}>
          {t('myRoadmap.buildRoadmap')}
        </Link>
        <Link href={`/${locale}/placement`} className={buttonClass('secondary')}>
          {t('placement.back')}
        </Link>
      </div>
    </div>
  );
}

function ReviewItem({ item, n }: { item: PlacementReviewItemDto; n: number }) {
  const { locale, t } = useI18n();
  const r = (k: string, v?: Record<string, string | number>) => t(`placement.result.${k}`, v);
  const mine = item.options.filter((o) => item.chosen.includes(o.id));
  const right = item.options.filter((o) => o.correct);
  return (
    <article className={`rounded-xl border bg-card p-4 sm:p-5 ${item.correct ? 'border-line' : 'border-warning/50'}`}>
      <div className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted">
        <span>{n}.</span>
        <Badge tone={item.correct ? 'success' : 'danger'}>{item.correct ? r('rightMark') : r('wrongMark')}</Badge>
        <span>{r('levelTag', { level: placementLevelLabels[placementLevelKey(item.level)][locale] })}</span>
        {item.subtopic && <span dir="ltr">· {item.subtopic}</span>}
        <span>· {r('confidenceWas', { confidence: placementConfidenceLabels[item.confidence][locale] })}</span>
      </div>
      <p dir="ltr" className="mt-2 text-start font-semibold whitespace-pre-line text-fg">
        {item.promptEn}
      </p>
      <dl className="mt-2 grid gap-1 text-[0.9375rem]">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-muted">{r('yourAnswer')}:</dt>
          <dd dir="ltr">{mine.map((o) => o.labelEn).join(' · ')}</dd>
        </div>
        {!item.correct && (
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-muted">{r('correctAnswer')}:</dt>
            <dd dir="ltr">{right.map((o) => o.labelEn).join(' · ')}</dd>
          </div>
        )}
      </dl>
      {item.explanationEn && (
        <p dir="ltr" className="mt-2 text-start text-sm whitespace-pre-line text-body">
          {item.explanationEn}
        </p>
      )}
    </article>
  );
}
