'use client';

import {
  EVENT_KINDS,
  EVENT_MODES,
  eventKindLabels,
  eventModeLabels,
  readRubric,
  readTracks,
  type EventKind,
  type EventMode,
  type EventRubricItem,
  type EventTrack,
} from '@academy/shared';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { CheckboxField, SelectField, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { fromLocalInput, toLocalInput } from './CourseForm';
import { MarkdownField } from './MarkdownField';

/** The community-event part of the admin session form (the Events section, check-in, project, share image). */
export interface CommunityFormValue {
  inEvents: boolean;
  mode: EventMode;
  kind: EventKind | null;
  venueEn: string;
  venueAr: string;
  city: string;
  venueMapUrl: string;
  partnerName: string;
  tracks: EventTrack[];
  checkInOpensAt: string;
  checkInClosesAt: string;
  attendanceCertificate: boolean;
  projectEnabled: boolean;
  projectBriefEn: string;
  projectBriefAr: string;
  projectDeadline: string;
  projectRubric: EventRubricItem[];
  projectPassScore: string;
  shareTemplate: string;
  shareTextEn: string;
}

/** The stored fields, as the admin API returns them. */
export interface AdminCommunityEvent {
  id?: string;
  inEvents?: boolean;
  mode?: EventMode;
  kind?: EventKind | null;
  venueEn?: string;
  venueAr?: string;
  city?: string;
  venueMapUrl?: string | null;
  partnerName?: string;
  tracks?: unknown;
  checkInOpensAt?: string | null;
  checkInClosesAt?: string | null;
  checkInCode?: string | null;
  attendanceCertificate?: boolean;
  projectEnabled?: boolean;
  projectBriefEn?: string;
  projectBriefAr?: string;
  projectDataName?: string | null;
  projectDeadline?: string | null;
  projectRubric?: unknown;
  projectPassScore?: number | null;
  shareTemplate?: string;
  shareTextEn?: string;
  shareBackgroundKey?: string | null;
}

export const EMPTY_COMMUNITY: CommunityFormValue = {
  inEvents: false,
  mode: 'ONLINE',
  kind: null,
  venueEn: '',
  venueAr: '',
  city: '',
  venueMapUrl: '',
  partnerName: '',
  tracks: [],
  checkInOpensAt: '',
  checkInClosesAt: '',
  attendanceCertificate: false,
  projectEnabled: false,
  projectBriefEn: '',
  projectBriefAr: '',
  projectDeadline: '',
  projectRubric: [],
  projectPassScore: '',
  shareTemplate: 'classic',
  shareTextEn: '',
};

export function toCommunityForm(e: AdminCommunityEvent): CommunityFormValue {
  return {
    inEvents: e.inEvents ?? false,
    mode: e.mode ?? 'ONLINE',
    kind: e.kind ?? null,
    venueEn: e.venueEn ?? '',
    venueAr: e.venueAr ?? '',
    city: e.city ?? '',
    venueMapUrl: e.venueMapUrl ?? '',
    partnerName: e.partnerName ?? '',
    tracks: readTracks(e.tracks),
    checkInOpensAt: toLocalInput(e.checkInOpensAt),
    checkInClosesAt: toLocalInput(e.checkInClosesAt),
    attendanceCertificate: e.attendanceCertificate ?? false,
    projectEnabled: e.projectEnabled ?? false,
    projectBriefEn: e.projectBriefEn ?? '',
    projectBriefAr: e.projectBriefAr ?? '',
    projectDeadline: toLocalInput(e.projectDeadline),
    projectRubric: readRubric(e.projectRubric),
    projectPassScore: e.projectPassScore?.toString() ?? '',
    shareTemplate: e.shareTemplate || 'classic',
    shareTextEn: e.shareTextEn ?? '',
  };
}

/** What the form sends (the API's community fields). */
export function communityPayload(c: CommunityFormValue) {
  return {
    ...c,
    venueMapUrl: c.venueMapUrl || null,
    checkInOpensAt: fromLocalInput(c.checkInOpensAt),
    checkInClosesAt: fromLocalInput(c.checkInClosesAt),
    projectDeadline: fromLocalInput(c.projectDeadline),
    projectPassScore: c.projectPassScore === '' ? null : Number(c.projectPassScore),
  };
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card>
      <fieldset>
        <legend className="text-lg font-semibold text-fg">{title}</legend>
        {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
      </fieldset>
    </Card>
  );
}

const keyOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

export function CommunityEventFields({
  value: c,
  onChange,
  errors,
  stored,
}: {
  value: CommunityFormValue;
  onChange: (next: CommunityFormValue) => void;
  errors: Record<string, string>;
  /** The saved event (uploads and links need its id). */
  stored?: AdminCommunityEvent;
}) {
  const { locale, t } = useI18n();
  const f = (k: string) => t(`events.admin.fields.${k}`);
  const set = <K extends keyof CommunityFormValue>(k: K) => (v: CommunityFormValue[K]) => onChange({ ...c, [k]: v });
  const err = (prefix: string) => Object.entries(errors).find(([k]) => k === prefix || k.startsWith(`${prefix}.`))?.[1];

  return (
    <>
      <Section title={t('events.admin.section')} hint={t('events.admin.sectionHint')}>
        <div className="sm:col-span-2">
          <CheckboxField label={f('inEvents')} hint={f('inEventsHint')} checked={c.inEvents} onChange={set('inEvents')} />
        </div>
        {c.inEvents && (
          <>
            <SelectField
              label={f('mode')}
              required
              value={c.mode}
              onChange={(x) => set('mode')((x ?? 'ONLINE') as EventMode)}
              options={EVENT_MODES.map((m) => ({ value: m, label: eventModeLabels[m][locale] }))}
            />
            <SelectField
              label={f('kind')}
              placeholder="—"
              value={c.kind ?? ''}
              onChange={(x) => set('kind')((x || null) as EventKind | null)}
              options={EVENT_KINDS.map((k) => ({ value: k, label: eventKindLabels[k][locale] }))}
            />
            <TextField label={f('venueEn')} value={c.venueEn} onChange={set('venueEn')} error={errors.venueEn} maxLength={300} />
            <TextField label={f('venueAr')} dir="rtl" value={c.venueAr} onChange={set('venueAr')} error={errors.venueAr} maxLength={300} />
            <TextField label={f('city')} value={c.city} onChange={set('city')} error={errors.city} maxLength={120} />
            <TextField label={f('venueMapUrl')} type="url" dir="ltr" value={c.venueMapUrl} onChange={set('venueMapUrl')} error={errors.venueMapUrl} />
            <TextField label={f('partnerName')} value={c.partnerName} onChange={set('partnerName')} error={errors.partnerName} maxLength={160} />
            <div className="sm:col-span-2">
              <TrackEditor tracks={c.tracks} onChange={set('tracks')} error={err('tracks')} />
            </div>
            <TextField
              label={f('checkInOpensAt')}
              hint={f('checkInWindowHint')}
              type="datetime-local"
              value={c.checkInOpensAt}
              onChange={set('checkInOpensAt')}
              error={errors.checkInOpensAt}
            />
            <TextField label={f('checkInClosesAt')} type="datetime-local" value={c.checkInClosesAt} onChange={set('checkInClosesAt')} error={errors.checkInClosesAt} />
            <div className="sm:col-span-2">
              <CheckboxField label={f('attendanceCertificate')} hint={f('attendanceCertificateHint')} checked={c.attendanceCertificate} onChange={set('attendanceCertificate')} />
            </div>
            {stored?.id && (
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Link href={`/${locale}/admin/sessions/${stored.id}/check-in`} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[0.9375rem] font-medium hover:bg-muted-bg">
                  {t('events.admin.checkInQr')}
                </Link>
                <Link href={`/${locale}/admin/sessions/${stored.id}/attendees`} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[0.9375rem] font-medium hover:bg-muted-bg">
                  {t('events.admin.attendees')}
                </Link>
              </div>
            )}
          </>
        )}
      </Section>

      {c.inEvents && (
        <Section title={t('events.admin.project')} hint={t('events.admin.projectHint')}>
          <div className="sm:col-span-2">
            <CheckboxField label={f('projectEnabled')} checked={c.projectEnabled} onChange={set('projectEnabled')} />
          </div>
          {c.projectEnabled && (
            <>
              <MarkdownField label={f('projectBriefEn')} hint={t('admin.courses.fields.markdownHint')} value={c.projectBriefEn} onChange={set('projectBriefEn')} rows={10} />
              <MarkdownField label={f('projectBriefAr')} hint={t('admin.courses.fields.markdownHint')} dir="rtl" value={c.projectBriefAr} onChange={set('projectBriefAr')} rows={10} />
              <TextField label={f('projectDeadline')} type="datetime-local" value={c.projectDeadline} onChange={set('projectDeadline')} error={errors.projectDeadline} />
              <TextField
                label={f('projectPassScore')}
                hint={f('projectPassScoreHint')}
                type="number"
                inputMode="numeric"
                min={0}
                value={c.projectPassScore}
                onChange={set('projectPassScore')}
                error={errors.projectPassScore}
              />
              <div className="sm:col-span-2">
                <RubricEditor rubric={c.projectRubric} onChange={set('projectRubric')} error={err('projectRubric')} />
              </div>
              <div className="sm:col-span-2">
                {stored?.id ? (
                  <FileSlot
                    label={f('projectData')}
                    hint={f('projectDataHint')}
                    accept="application/pdf"
                    current={stored.projectDataName ?? null}
                    endpoint={`/admin/community-events/${stored.id}/project-file`}
                  />
                ) : (
                  <p className="text-sm text-muted">{t('events.admin.saveFirst')}</p>
                )}
              </div>
            </>
          )}
        </Section>
      )}

      {c.inEvents && (
        <Section title={t('events.admin.share')} hint={t('events.admin.shareHint')}>
          <TextField label={f('shareTemplate')} dir="ltr" value={c.shareTemplate} onChange={set('shareTemplate')} error={errors.shareTemplate} maxLength={40} />
          <TextField label={f('shareTextEn')} hint={f('shareTextHint')} value={c.shareTextEn} onChange={set('shareTextEn')} error={errors.shareTextEn} maxLength={300} />
          <div className="sm:col-span-2">
            {stored?.id ? (
              <FileSlot
                label={f('shareBackground')}
                accept="image/jpeg,image/png,image/webp"
                current={stored.shareBackgroundKey ? t('events.admin.uploaded') : null}
                endpoint={`/admin/community-events/${stored.id}/share-background`}
              />
            ) : (
              <p className="text-sm text-muted">{t('events.admin.saveFirst')}</p>
            )}
          </div>
        </Section>
      )}
    </>
  );
}

function TrackEditor({ tracks, onChange, error }: { tracks: EventTrack[]; onChange: (t: EventTrack[]) => void; error?: string }) {
  const { t } = useI18n();
  const f = (k: string) => t(`events.admin.fields.${k}`);
  const update = (i: number, next: Partial<EventTrack>) => onChange(tracks.map((x, j) => (j === i ? { ...x, ...next } : x)));
  return (
    <div>
      <p className="text-sm font-semibold text-fg">{f('tracks')}</p>
      <p className="mt-1 text-xs text-muted">{f('tracksHint')}</p>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
      <ul className="mt-3 space-y-3">
        {tracks.map((tr, i) => (
          <li key={i} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_8rem_auto]">
            <TextField label={f('trackEn')} required value={tr.en} onChange={(en) => update(i, { en, key: tr.key || keyOf(en) })} maxLength={120} />
            <TextField label={f('trackAr')} dir="rtl" value={tr.ar} onChange={(ar) => update(i, { ar })} maxLength={120} />
            <TextField label={f('key')} dir="ltr" value={tr.key} onChange={(key) => update(i, { key })} maxLength={40} />
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(tracks.filter((_, j) => j !== i))}>
              {t('admin.common.delete')}
            </Button>
          </li>
        ))}
      </ul>
      {tracks.length < 20 && (
        <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => onChange([...tracks, { key: '', en: '', ar: '' }])}>
          {f('addTrack')}
        </Button>
      )}
    </div>
  );
}

function RubricEditor({ rubric, onChange, error }: { rubric: EventRubricItem[]; onChange: (r: EventRubricItem[]) => void; error?: string }) {
  const { t } = useI18n();
  const f = (k: string) => t(`events.admin.fields.${k}`);
  const update = (i: number, next: Partial<EventRubricItem>) => onChange(rubric.map((x, j) => (j === i ? { ...x, ...next } : x)));
  const total = rubric.reduce((s, r) => s + (Number(r.points) || 0), 0);
  return (
    <div>
      <p className="text-sm font-semibold text-fg">
        {f('rubric')} <span className="font-normal text-muted">({t('events.admin.rubricTotal', { total: String(total) })})</span>
      </p>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
      <ul className="mt-3 space-y-4">
        {rubric.map((r, i) => (
          <li key={i} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2">
            <TextField label={f('criterionEn')} required value={r.en} onChange={(en) => update(i, { en, key: r.key || keyOf(en) })} maxLength={160} />
            <TextField label={f('criterionAr')} dir="rtl" value={r.ar} onChange={(ar) => update(i, { ar })} maxLength={160} />
            <TextField label={f('key')} dir="ltr" value={r.key} onChange={(key) => update(i, { key })} maxLength={40} />
            <TextField label={f('points')} type="number" inputMode="numeric" min={0} value={String(r.points)} onChange={(p) => update(i, { points: Number(p || 0) })} />
            <TextField label={f('descriptionEn')} value={r.descriptionEn} onChange={(descriptionEn) => update(i, { descriptionEn })} maxLength={2000} />
            <TextField label={f('descriptionAr')} dir="rtl" value={r.descriptionAr} onChange={(descriptionAr) => update(i, { descriptionAr })} maxLength={2000} />
            <div className="sm:col-span-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(rubric.filter((_, j) => j !== i))}>
                {t('admin.common.delete')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {rubric.length < 30 && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={() => onChange([...rubric, { key: '', en: '', ar: '', points: 10, descriptionEn: '', descriptionAr: '' }])}
        >
          {f('addCriterion')}
        </Button>
      )}
    </div>
  );
}

/** Uploads or removes one file of a saved event (takes effect at once, outside the form's Save). */
function FileSlot({ label, hint, accept, current, endpoint }: { label: string; hint?: string; accept: string; current: string | null; endpoint: string }) {
  const { t } = useI18n();
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set('file', file);
    try {
      const r = await api<{ projectDataName?: string }>(endpoint, { method: 'POST', body });
      setName(r.projectDataName ?? t('events.admin.uploaded'));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(endpoint, { method: 'DELETE' });
      setName(null);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="text-sm font-semibold text-fg">{label}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <span className="text-[0.9375rem] text-body">{name ?? t('events.admin.noFile')}</span>
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line px-4 text-[0.9375rem] font-medium hover:bg-muted-bg">
          <input type="file" accept={accept} className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
          {busy ? t('admin.common.loading') : name ? t('events.admin.replace') : t('events.admin.upload')}
        </label>
        {name && (
          <Button type="button" variant="ghost" size="sm" onClick={remove} disabled={busy}>
            {t('admin.common.delete')}
          </Button>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
