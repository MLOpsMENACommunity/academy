'use client';

import Link from 'next/link';
import { buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';

/** The admin pages of a community event: photos, check-in QR, attendees, certificates and projects. */
export function CommunityEventLinks({ id }: { id: string }) {
  const { locale, t } = useI18n();
  const links: [string, string][] = [
    [`/${locale}/admin/sessions/${id}/photos`, `📸 ${t('events.admin.photos.title')}`],
    [`/${locale}/admin/sessions/${id}/check-in`, t('events.admin.checkInQr')],
    [`/${locale}/admin/sessions/${id}/attendees`, t('events.admin.attendees')],
    [`/${locale}/admin/events/${id}/certificates`, t('events.admin.certificates')],
    [`/${locale}/admin/events/${id}/projects`, t('events.admin.projects')],
  ];
  return (
    <>
      {links.map(([href, label]) => (
        <Link key={href} href={href} className={buttonClass('secondary', 'md')}>
          {label}
        </Link>
      ))}
    </>
  );
}
