'use client';

import { whatToLearnNext, type MyCertificateDto, type NextCourseCandidate } from '@academy/shared';
import Link from 'next/link';
import { Arrow } from '@/components/ui/Icons';
import { useI18n } from '@/i18n/client';
import { pick } from '@/lib/sessions';

export interface WhatNextData {
  catalog: NextCourseCandidate[];
  /** Learning paths as ordered course slugs, with their title in the page's language. */
  paths: { slug: string; title: string; courseSlugs: string[] }[];
}

/**
 * "What to learn next" (FEATURES.md 7.2): under the latest course certificate, up to three courses
 * to take next (the next one in its learning path, then shared topics), and the personal roadmap.
 */
export function WhatNext({ certificates, data, taken }: { certificates: MyCertificateDto[]; data: WhatNextData; taken: string[] }) {
  const { locale, t } = useI18n();
  const latest = certificates.find((c) => c.status === 'VALID' && c.courseSlug && !c.eventSlug);
  if (!latest?.courseSlug) return null;
  const finished = latest.courseSlug;
  const next = whatToLearnNext({
    finished,
    catalog: data.catalog,
    paths: data.paths,
    taken: [...taken, ...certificates.flatMap((c) => (c.courseSlug ? [c.courseSlug] : []))],
  });
  const pathTitle = (slug: string | null) => data.paths.find((p) => p.slug === slug)?.title ?? '';
  return (
    <div className="flex flex-col gap-3 rounded-card border border-line bg-card p-5" data-testid="what-next">
      <div>
        <h3 className="text-lg font-medium text-fg">{t('whatNext.title')}</h3>
        <p className="text-sm text-muted">{t('whatNext.intro', { course: pick(locale, latest.courseTitleEn, latest.courseTitleAr) })}</p>
      </div>
      {next.length > 0 && (
        <ul className="flex flex-col divide-y divide-line-soft">
          {next.map((n) => (
            <li key={n.slug}>
              <Link href={`/${locale}/courses/${n.slug}`} className="flex min-h-11 items-center justify-between gap-3 py-2 text-fg hover:text-primary">
                <span className="min-w-0">
                  <span className="block font-medium">{pick(locale, n.titleEn, n.titleAr)}</span>
                  <span className="block text-sm text-muted">
                    {n.reason === 'path' ? t('whatNext.inPath', { path: pathTitle(n.pathSlug) }) : t('whatNext.sameTopic')}
                  </span>
                </span>
                <Arrow className="shrink-0 text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/${locale}/my-roadmap`} className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline">
        {t('whatNext.roadmap')} <Arrow />
      </Link>
    </div>
  );
}
