'use client';

import Link from 'next/link';
import { useI18n } from '@/i18n/client';

/** Header of Admin → Events → event → Certificates / Final projects: back link, title and the two tabs. */
export function EventAdminHeader({ id, title, current }: { id: string; title: string; current: 'certificates' | 'projects' }) {
  const { locale, t } = useI18n();
  const a = (k: string, v?: Record<string, string | number>) => t(`eventCerts.admin.${k}`, v);
  const base = `/${locale}/admin/events/${id}`;
  const tabs = [
    { key: 'certificates', label: a('tabCertificates') },
    { key: 'projects', label: a('tabProjects') },
  ] as const;
  return (
    <div className="flex flex-col gap-3">
      <Link href={`/${locale}/admin/sessions/${id}`} className="inline-flex min-h-11 items-center text-sm text-muted hover:underline">
        <span aria-hidden className="inline-block rtl:rotate-180">←</span> {a('back')}
      </Link>
      <h1 className="min-w-0 text-3xl break-words">{a(current === 'certificates' ? 'certificatesTitle' : 'projectsTitle', { title })}</h1>
      <nav aria-label={title} className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={`${base}/${tab.key}`}
            aria-current={tab.key === current ? 'page' : undefined}
            className={`flex min-h-10 items-center rounded-full border px-4 text-sm font-medium ${tab.key === current ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong bg-card text-body hover:bg-muted-bg'}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

