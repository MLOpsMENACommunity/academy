import 'server-only';
import { allRoadmapRefs, type Locale } from '@academy/shared';
import type { Translate } from '@/i18n/translator';
import { getRoadmaps, localizeRoadmap, phaseLabel } from './roadmaps';

/** A roadmap phase as /my-roadmap links to it. */
export interface PhaseLink {
  /** "Basic MLOps Engineer · Phase 2: MLOps Core" in the reader's language. */
  title: string;
  roadmapTitle: string;
  phase: string;
  href: string;
}

export const phaseKey = (roadmap: string, phase: string) => `${roadmap}#${phase}`;

/** Every phase the personal roadmap can point at, keyed by phaseKey; phases that no longer exist are left out. */
export function phaseLinks(locale: Locale, t: Translate): Record<string, PhaseLink> {
  const roadmaps = getRoadmaps().map((r) => localizeRoadmap(r, locale));
  const out: Record<string, PhaseLink> = {};
  for (const ref of allRoadmapRefs()) {
    const r = roadmaps.find((x) => x.slug === ref.roadmap);
    const p = r?.phases.find((x) => x.label === ref.phase);
    if (!r || !p) continue;
    out[phaseKey(ref.roadmap, ref.phase)] = {
      title: `${phaseLabel(t, p.label)}: ${p.title}`,
      roadmapTitle: r.title,
      phase: p.label,
      href: `/${locale}/roadmaps/${r.slug}#${p.id}`,
    };
  }
  return out;
}
