'use client';

import {
  buildMyRoadmap,
  courseAvailabilityText,
  PLACEMENT_DOMAIN_INFO,
  placementLevelKey,
  placementLevelLabels,
  type CourseAvailability,
  type MyRoadmapDomain,
  type MyRoadmapDto,
  type RoadmapCourse,
  type RoadmapRef,
} from '@academy/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { Badge, type Tone } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { stagger } from '@/lib/motion';
import type { PhaseLink } from '@/lib/my-roadmap-links';
import { placementError } from './placement-error';

export interface RoadmapCourseCard extends RoadmapCourse {
  title: string;
  availability: CourseAvailability;
  selfPaced: boolean;
}

const AVAILABILITY_TONE: Record<CourseAvailability, Tone> = { OPEN: 'success', UPCOMING: 'accent', CLOSED: 'neutral' };

const STATUS_TONE: Record<string, Tone> = { MISCONCEPTION: 'danger', GAP: 'warning', OK: 'info' };
const key = (r: RoadmapRef) => `${r.roadmap}#${r.phase}`;

/** /my-roadmap: per tested domain, what to fix, what to learn next, courses and a time estimate. */
export function MyRoadmapView(props: { courses: RoadmapCourseCard[]; phases: Record<string, PhaseLink> }) {
  return <RequireAuth>{() => <Inner {...props} />}</RequireAuth>;
}

function Inner({ courses, phases }: { courses: RoadmapCourseCard[]; phases: Record<string, PhaseLink> }) {
  const { locale, t } = useI18n();
  const [data, setData] = useState<MyRoadmapDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<MyRoadmapDto>('/placement/roadmap')
      .then(setData)
      .catch((err) => setError(placementError(err, t)));
  }, [t]);
  const roadmap = useMemo(() => (data ? buildMyRoadmap(data, courses) : null), [data, courses]);

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!roadmap || !data) return <PageSpinner />;
  const m = (k: string, v?: Record<string, string | number>) => t(`myRoadmap.${k}`, v);
  if (!roadmap.domains.length)
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-body">{m('empty')}</p>
        <Link href={`/${locale}/placement`} className={buttonClass('primary')}>
          {m('takeTest')}
        </Link>
      </div>
    );
  return (
    <div className="flex flex-col gap-8">
      <p className="text-sm text-muted">{data.weeklyHours ? m('hoursFromProfile') : m('hoursDefault')}</p>
      {roadmap.domains.map((d, i) => (
        <DomainPlan key={d.domain} index={i} d={d} perWeek={roadmap.hoursPerWeek} phases={phases} courses={courses} />
      ))}
      {roadmap.untested.length > 0 && (
        <section aria-labelledby="untested" className="rounded-xl border border-line bg-muted-bg p-5">
          <h2 id="untested" className="text-lg">
            {m('untestedTitle')}
          </h2>
          <p className="mt-1 text-sm text-muted">{m('untestedHelp')}</p>
          <p className="mt-2 text-[0.9375rem] text-body">{roadmap.untested.map((x) => PLACEMENT_DOMAIN_INFO[x].label[locale]).join(' · ')}</p>
          <Link href={`/${locale}/placement`} className={`${buttonClass('secondary', 'sm')} mt-3`}>
            {m('takeTest')}
          </Link>
        </section>
      )}
      <p className="text-sm text-muted">{m('retest')}</p>
    </div>
  );
}

function PhaseList({ refs, phases }: { refs: RoadmapRef[]; phases: Record<string, PhaseLink> }) {
  const links = refs.map((r) => phases[key(r)]).filter((p): p is PhaseLink => Boolean(p));
  if (!links.length) return null;
  return (
    <ul className="mt-1 flex flex-col gap-1">
      {links.map((p) => (
        <li key={p.href}>
          <Link href={p.href} className="text-[0.9375rem] text-primary underline-offset-2 hover:underline">
            {p.title}
          </Link>{' '}
          <span className="text-sm text-muted">({p.roadmapTitle})</span>
        </li>
      ))}
    </ul>
  );
}

function DomainPlan({ d, index, perWeek, phases, courses }: { d: MyRoadmapDomain; index: number; perWeek: number; phases: Record<string, PhaseLink>; courses: RoadmapCourseCard[] }) {
  const { locale, t } = useI18n();
  const m = (k: string, v?: Record<string, string | number>) => t(`myRoadmap.${k}`, v);
  const level = placementLevelLabels[placementLevelKey(d.level)][locale];
  const target = d.target ? placementLevelLabels[placementLevelKey(d.target)][locale] : null;
  const id = `plan-${d.domain}`;
  return (
    <section aria-labelledby={id} className="stagger-in flex flex-col gap-4 rounded-xl border border-line bg-card p-5 sm:p-6" style={stagger(index)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={id} className="text-xl">
            {PLACEMENT_DOMAIN_INFO[d.domain].label[locale]}
          </h2>
          <p className="mt-1 text-sm text-body">
            {m('levelLine', { level })} · {target ? m('targetLine', { level: target }) : m('senior')}
          </p>
        </div>
        <Link href={`/${locale}/placement/${d.attemptId}`} className="text-sm underline">
          {m('seeResult')}
        </Link>
      </div>
      <p className="text-sm text-muted">{m('estimate', { hours: d.hours, weeks: d.weeks, perWeek })}</p>

      {d.focus.length > 0 && (
        <div>
          <h3 className="text-base">1. {m('fixTitle')}</h3>
          <p className="text-sm text-muted">{m('fixHelp')}</p>
          <ul className="mt-2 flex flex-col gap-3">
            {d.focus.map((f) => (
              <li key={f.subtopic} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS_TONE[f.status] ?? 'neutral'}>{m(`status.${f.status}`)}</Badge>
                  <span dir="ltr" className="font-medium text-fg">
                    {f.subtopic}
                  </span>
                </div>
                <PhaseList refs={f.refs} phases={phases} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {d.next.length > 0 && (
        <div>
          <h3 className="text-base">
            {d.focus.length > 0 ? '2. ' : '1. '}
            {target ? m('nextTitle', { level: target }) : m('nextTitleSenior')}
          </h3>
          <PhaseList refs={d.next} phases={phases} />
        </div>
      )}
      <p className="text-sm text-muted">{m('free')}</p>

      <div>
        <h3 className="text-base">{m('coursesTitle')}</h3>
        {d.courses.length ? (
          <ul className="mt-2 flex flex-col gap-2">
            {d.courses.map((slug) => {
              const c = courses.find((x) => x.slug === slug)!;
              return (
                <li key={slug} className="flex flex-wrap items-center gap-2">
                  <Link href={`/${locale}/courses/${slug}`} className="font-medium text-primary underline-offset-2 hover:underline">
                    {c.title}
                  </Link>
                  <Badge tone={AVAILABILITY_TONE[c.availability]}>{courseAvailabilityText(c, locale)}</Badge>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">{m('noCourses')}</p>
        )}
      </div>
    </section>
  );
}
