import { Fragment } from 'react';
import { stagger } from '@/lib/motion';

/** A line whose words rise in one after another. Plain text for screen readers and search. */
export function AnimatedWords({ text, start = 0 }: { text: string; start?: number }) {
  const words = text.split(' ');
  return (
    <>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="anim-word" style={stagger(start + i)}>
            {w}
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </>
  );
}

/** Soft logo-colour light drifting behind the hero. Decorative. */
export function HeroBlobs() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="hero-blob -top-32 -end-16 h-96 w-96 bg-logo-cyan" />
      <div
        className="hero-blob -bottom-40 end-[38%] h-80 w-80 bg-logo-orange"
        style={{ animationDelay: '-5s' }}
      />
      <div
        className="hero-blob top-10 -start-24 h-72 w-72 bg-logo-green"
        style={{ animationDelay: '-9s' }}
      />
    </div>
  );
}

const PIPE = 'M40 70 C115 15 115 125 190 70 S265 15 340 70 S415 125 490 70';
const STAGES = [
  { x: 40, label: 'Data' },
  { x: 190, label: 'Train' },
  { x: 340, label: 'Deploy' },
  { x: 490, label: 'Monitor' },
];
const DOTS = [
  { r: 7, fill: 'var(--logo-orange)', begin: '0s' },
  { r: 6, fill: 'var(--logo-green)', begin: '-1.3s' },
  { r: 5, fill: 'var(--logo-amber)', begin: '-2.6s' },
];

/** The ML lifecycle as a live line: data flows from Data to Monitor. */
export function HeroPipeline({ label }: { label: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 530 150"
      className="block h-auto w-full"
      direction="ltr"
    >
      <path d={PIPE} fill="none" stroke="var(--track)" strokeWidth={10} strokeLinecap="round" />
      <path
        d={PIPE}
        fill="none"
        stroke="var(--logo-cyan)"
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray="8 12"
        className="anim-flow"
      />
      {DOTS.map((d) => (
        <circle key={d.begin} r={d.r} fill={d.fill} className="anim-dot">
          <animateMotion dur="4s" begin={d.begin} repeatCount="indefinite" path={PIPE} />
        </circle>
      ))}
      {STAGES.map((s) => (
        <g key={s.label}>
          <circle
            cx={s.x}
            cy={70}
            r={20}
            fill="var(--surface-card)"
            stroke="var(--brand-primary)"
            strokeWidth={3}
          />
          <text
            x={s.x}
            y={122}
            textAnchor="middle"
            fontSize={14}
            fontWeight={600}
            fill="var(--text)"
            fontFamily="var(--font-latin)"
          >
            {s.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** A strip of topics that scrolls on its own (pauses on hover; a still list for reduced motion). */
export function TopicMarquee({ label, topics }: { label: string; topics: string[] }) {
  const tones = [
    'bg-info-soft text-info',
    'bg-accent-soft text-accent',
    'bg-success-soft text-success',
    'bg-muted-bg text-fg',
  ];
  const chip = (t: string, i: number) => (
    <li
      key={t}
      className={`whitespace-nowrap rounded-full px-4 py-2 text-[0.9375rem] font-medium ${tones[i % tones.length]}`}
    >
      {t}
    </li>
  );
  return (
    <div className="marquee" dir="ltr">
      <div className="marquee-track">
        <ul aria-label={label} className="flex gap-3">
          {topics.map(chip)}
        </ul>
        <ul aria-hidden className="marquee-repeat flex gap-3">
          {topics.map(chip)}
        </ul>
      </div>
    </div>
  );
}
