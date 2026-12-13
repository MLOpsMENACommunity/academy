'use client';

import type { EventAttendanceDto, EventTrack } from '@academy/shared';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { AttendanceForm } from './AttendanceForm';

/** "You attended": a signed-in attendee's check-in form, with Edit (no code needed). Nothing for anyone else. */
export function AttendedPanel({ slug, tracks }: { slug: string; tracks: EventTrack[] }) {
  const { locale, t } = useI18n();
  const { user } = useAuth();
  const [attendance, setAttendance] = useState<EventAttendanceDto | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!user) return setAttendance(null);
    let live = true;
    api<{ attendance: EventAttendanceDto | null }>(`/community-events/${slug}/attendance`)
      .then((r) => live && setAttendance(r.attendance))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [user, slug]);

  if (!attendance) return null;
  const trackNames = attendance.tracks.map((k) => tracks.find((x) => x.key === k)).flatMap((x) => (x ? [(locale === 'ar' && x.ar) || x.en] : []));

  return (
    <section aria-labelledby="attended" className="rounded-card border border-success/30 bg-success-soft p-5 sm:p-6">
      <h2 id="attended" className="text-xl">
        {t('events.attended.title')}
      </h2>
      {editing ? (
        <div className="mt-4">
          <AttendanceForm
            slug={slug}
            tracks={tracks}
            initial={attendance}
            onSaved={(a) => {
              setAttendance(a);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-start gap-4">
          {attendance.hasPhoto && (
            <Image
              src={`/api/community-events/${slug}/attendance/photo?v=${encodeURIComponent(attendance.updatedAt)}`}
              alt=""
              width={72}
              height={72}
              unoptimized
              className="size-18 shrink-0 rounded-full object-cover"
            />
          )}
          <dl className="min-w-0 flex-1 space-y-1 text-[0.9375rem]">
            <div>
              <dt className="sr-only">{t('events.form.fullName')}</dt>
              <dd className="font-semibold text-fg">{attendance.fullName}</dd>
            </div>
            <div>
              <dt className="sr-only">{t('events.form.headline')}</dt>
              <dd className="text-body">{attendance.headline}</dd>
            </div>
            {attendance.linkedinUrl && (
              <div>
                <dt className="sr-only">{t('events.form.linkedin')}</dt>
                <dd dir="ltr" className="truncate text-start text-muted">
                  {attendance.linkedinUrl}
                </dd>
              </div>
            )}
            {trackNames.length > 0 && (
              <div>
                <dt className="inline font-medium text-fg">{t('events.form.tracks')}: </dt>
                <dd className="inline text-body">{trackNames.join(locale === 'ar' ? '، ' : ', ')}</dd>
              </div>
            )}
          </dl>
          <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
            {t('common.edit')}
          </Button>
        </div>
      )}
    </section>
  );
}
