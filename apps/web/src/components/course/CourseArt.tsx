import type { CourseSummaryDto } from '@academy/shared';
import type { ReactNode } from 'react';

/**
 * The course card's banner when the course has no card image: a gradient and a line icon,
 * both picked from the course itself (its topics, slug and title), so every course keeps
 * the same look without anything to set in Admin.
 */
// One hue each (a darker and a lighter shade), never two different colours.
const GRADIENTS = [
  ['#086a75', '#0e9aa8'],
  ['#4b3bb5', '#6a5ad6'],
  ['#3c4bd6', '#5d6be6'],
  ['#1d4f9e', '#2c68c4'],
  ['#a8460d', '#c9611c'],
  ['#1f2937', '#374151'],
] as const;

type Art = 'layers' | 'sparkle' | 'network' | 'wheel' | 'rocket';

const ICONS: Record<Art, ReactNode> = {
  layers: (
    <>
      <path d="M12 3 3 8l9 5 9-5-9-5Z" />
      <path d="m3 13 9 5 9-5" />
      <path d="m3 17.5 9 5 9-5" opacity=".6" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      <path d="M12 7c.8 2.6 2.4 4.2 5 5-2.6.8-4.2 2.4-5 5-.8-2.6-2.4-4.2-5-5 2.6-.8 4.2-2.4 5-5Z" />
    </>
  ),
  network: (
    <>
      <rect x="9" y="2.5" width="6" height="5" rx="1" />
      <rect x="2.5" y="16.5" width="6" height="5" rx="1" />
      <rect x="15.5" y="16.5" width="6" height="5" rx="1" />
      <path d="M12 7.5v4.5M5.5 16.5V12h13v4.5" />
    </>
  ),
  wheel: (
    <>
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5V9M12 15v5.5M3.5 12H9M15 12h5.5M6 6l3.9 3.9M14.1 14.1 18 18M18 6l-3.9 3.9M9.9 14.1 6 18" />
    </>
  ),
  rocket: (
    <>
      <path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9-.8-.8-2.1-.8-2.9-.1Z" />
      <path d="M12 15 9 12a22 22 0 0 1 2-4A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2Z" />
      <path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5" />
    </>
  ),
};

const RULES: [RegExp, Art][] = [
  [/kubernetes|k8s|container|docker|infra/, 'wheel'],
  [/llm|genai|gen-ai|rag|agent|langgraph|prompt/, 'sparkle'],
  [/architect|system-design|design/, 'network'],
  [/deploy|forward|fde|launch|career/, 'rocket'],
];

export function courseArt(c: Pick<CourseSummaryDto, 'slug' | 'titleEn' | 'topics'>): { art: Art; from: string; to: string } {
  const text = `${c.topics.join(' ')} ${c.slug} ${c.titleEn}`.toLowerCase();
  const art = RULES.find(([re]) => re.test(text))?.[1] ?? 'layers';
  let hash = 0;
  for (const ch of c.slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const [from, to] = GRADIENTS[hash % GRADIENTS.length]!;
  return { art, from, to };
}

export function CourseArtIcon({ art, size = 24, strokeWidth = 1.8, className }: { art: Art; size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
      {ICONS[art]}
    </svg>
  );
}
