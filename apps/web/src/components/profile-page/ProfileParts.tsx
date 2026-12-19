import type { CSSProperties, ReactNode } from 'react';
import { CountUp } from '@/components/home/CountUp';
import { Container } from '@/components/ui/Container';

/**
 * The shared layout of every profile page (students' /u pages, speakers, experts): a moving
 * cover in the logo colours, the photo in a ring, name and headline, role tags, actions,
 * counters and a row of in-page links to the sections below. Motion is calm and stops for
 * people who ask for less motion (see .profile-* in globals.css); text never fades.
 */

export type RoleTone = 'student' | 'speaker' | 'expert';

const TONES: Record<RoleTone, string> = {
  student: 'bg-logo-cyan-soft text-primary',
  speaker: 'bg-logo-orange-soft text-[#8a4a00]',
  expert: 'bg-logo-green-soft text-[#1d5426]',
};

export function ProfileCover({ children }: { children?: ReactNode }) {
  return (
    <div aria-hidden className="profile-cover relative h-32 overflow-hidden sm:h-44">
      <span className="profile-blob profile-blob-a" />
      <span className="profile-blob profile-blob-b" />
      <span className="profile-blob profile-blob-c" />
      <svg
        className="profile-cover-logo absolute end-6 top-5 hidden h-24 w-40 sm:block sm:end-12 sm:h-28 sm:w-48"
        viewBox="0 0 44 28"
        fill="none"
      >
        <defs>
          <linearGradient id="profile-cover-grad" x1="0" x2="1">
            <stop offset="0" stopColor="var(--logo-cyan)" />
            <stop offset=".4" stopColor="var(--logo-green)" />
            <stop offset=".7" stopColor="var(--logo-amber)" />
            <stop offset="1" stopColor="var(--logo-orange)" />
          </linearGradient>
        </defs>
        <path
          d="M4 14c0-5 3.6-8.5 8-8.5 7.5 0 12.5 17 20 17 4.4 0 8-3.5 8-8.5s-3.6-8.5-8-8.5c-7.5 0-12.5 17-20 17-4.4 0-8-3.5-8-8.5z"
          stroke="url(#profile-cover-grad)"
          strokeWidth="1.6"
          strokeLinecap="round"
          pathLength={100}
          className="profile-cover-path"
        />
      </svg>
      {children}
    </div>
  );
}

/** The photo (or initials) inside a slowly turning ring in the logo colours. */
export function ProfileAvatar({
  photo,
  name,
  size = 'lg',
}: {
  photo: ReactNode | null;
  name: string;
  size?: 'md' | 'lg';
}) {
  const box = size === 'lg' ? 'size-28 sm:size-36 text-4xl sm:text-5xl' : 'size-20 text-3xl';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join('')
    .toUpperCase();
  return (
    <span className="badge-pop relative inline-grid w-fit shrink-0 place-items-center self-start">
      <span aria-hidden className="profile-ring absolute inset-0 rounded-full" />
      <span
        className={`relative m-1 grid ${box} place-items-center overflow-hidden rounded-full border-4 border-card bg-linear-to-br from-logo-cyan-soft to-logo-orange-soft font-semibold text-fg [&>img]:size-full [&>img]:object-cover`}
      >
        {photo ?? <span aria-hidden>{initials}</span>}
      </span>
    </span>
  );
}

export type ProfileStat = { value: number; label: string };
export type ProfileNavItem = { id: string; label: string };

export function ProfileHeader({
  locale,
  name,
  headline,
  avatar,
  tags,
  actions,
  stats,
  links,
  nav,
  navLabel,
  top,
}: {
  locale: string;
  name: string;
  headline?: string | null;
  avatar: ReactNode;
  tags: { label: string; tone: RoleTone }[];
  actions?: ReactNode;
  stats: ProfileStat[];
  links?: ReactNode;
  nav: ProfileNavItem[];
  navLabel: string;
  /** Above the cover, e.g. a "back" link. */
  top?: ReactNode;
}) {
  return (
    <section className="border-b border-line bg-card">
      <ProfileCover>{top && <Container className="relative pt-3">{top}</Container>}</ProfileCover>
      <Container>
        <div className="relative -mt-16 flex flex-col gap-4 pb-6 sm:-mt-20 sm:flex-row sm:items-start sm:gap-7">
          {avatar}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:pt-24">
            <h1 className="text-[1.875rem] leading-tight sm:text-[2.375rem]" dir="auto">
              {name.split(' ').map((w, i) => (
                <span key={i} className="anim-word" style={{ '--i': i } as CSSProperties}>
                  {i > 0 && '\u00a0'}
                  {w}
                </span>
              ))}
            </h1>
            {headline && (
              <p className="text-[1.0625rem] text-muted" dir="auto">
                {headline}
              </p>
            )}
            {tags.length > 0 && (
              <ul className="mt-1 flex flex-wrap gap-2">
                {tags.map((tag, i) => (
                  <li
                    key={tag.label}
                    style={{ '--i': i + 2 } as CSSProperties}
                    className={`stagger-in rounded-full px-3 py-0.5 text-[0.8125rem] font-semibold ${TONES[tag.tone]}`}
                  >
                    {tag.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {actions && <div className="flex flex-wrap gap-2 sm:pt-24">{actions}</div>}
        </div>
        {(stats.length > 0 || links) && (
          <div className="flex flex-col gap-4 border-t border-line py-5 sm:flex-row sm:items-center sm:justify-between">
            {stats.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-10 gap-y-3 sm:flex">
                {stats.map((s) => (
                  <div key={s.label} className="flex flex-col-reverse">
                    <dt className="text-[0.8125rem] text-muted">{s.label}</dt>
                    <dd className="text-[1.75rem] leading-tight font-semibold text-fg">
                      <CountUp value={s.value} locale={locale} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {links}
          </div>
        )}
        {nav.length > 1 && (
          <nav
            aria-label={navLabel}
            className="-mb-px flex gap-6 overflow-x-auto border-t border-line text-[0.9375rem] font-medium"
          >
            {nav.map((n) => (
              <a
                key={n.id}
                href={`#${n.id}`}
                className="profile-tab inline-flex min-h-12 shrink-0 items-center border-b-[3px] border-transparent text-muted hover:border-line-strong hover:text-fg"
              >
                {n.label}
              </a>
            ))}
          </nav>
        )}
      </Container>
    </section>
  );
}

/** One card on a profile page; it rises in as it scrolls into view. */
export function ProfileSection({
  id,
  title,
  aside,
  children,
  className = '',
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className={`reveal scroll-mt-24 rounded-card border border-line bg-card p-5 sm:p-7 ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-h`} className="text-[1.25rem]">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Skill bars that fill in one after another. `level` is 1–5. */
export function SkillMeters({
  skills,
}: {
  skills: { key: string; name: string; level: number; levelLabel: string }[];
}) {
  return (
    <ul className="flex flex-col gap-3.5">
      {skills.map((s, i) => (
        <li key={s.key}>
          <div className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
            <span className="font-semibold text-fg" dir="auto">
              {s.name}
            </span>
            <span className="text-[0.8125rem] text-muted">{s.levelLabel}</span>
          </div>
          <div
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted-bg"
            role="meter"
            aria-label={s.name}
            aria-valuemin={1}
            aria-valuemax={5}
            aria-valuenow={s.level}
            aria-valuetext={s.levelLabel}
          >
            <span
              className="profile-bar block h-full rounded-full"
              style={
                { width: `${Math.min(5, Math.max(1, s.level)) * 20}%`, '--i': i } as CSSProperties
              }
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Skills as chips that pop in one after another. */
export function SkillChips({ skills, label }: { skills: string[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {skills.map((s, i) => (
        <li
          key={s}
          style={{ '--i': i } as CSSProperties}
          className="badge-pop rounded-full border border-line bg-muted-bg px-3.5 py-1.5 text-[0.875rem] font-medium text-fg"
          dir="auto"
        >
          {s}
        </li>
      ))}
    </ul>
  );
}

export type TimelineItem = {
  key: string;
  title: ReactNode;
  meta: ReactNode;
  tone: 'cyan' | 'green' | 'orange';
};

const DOT: Record<TimelineItem['tone'], string> = {
  cyan: 'border-logo-cyan',
  green: 'border-logo-green',
  orange: 'border-logo-orange',
};

/** Newest first: what they did at the academy. */
export function ProfileTimeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="relative flex flex-col gap-5 ps-7 before:absolute before:start-[0.4375rem] before:top-2 before:bottom-2 before:w-0.5 before:bg-line">
      {items.map((it, i) => (
        <li key={it.key} className="stagger-in relative" style={{ '--i': i } as CSSProperties}>
          <span
            aria-hidden
            className={`absolute -start-7 top-1.5 size-4 rounded-full border-[3px] bg-card ${DOT[it.tone]}`}
          />
          <p className="font-medium text-fg">{it.title}</p>
          <p className="text-[0.875rem] text-muted">{it.meta}</p>
        </li>
      ))}
    </ol>
  );
}
