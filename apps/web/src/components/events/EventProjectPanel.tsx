'use client';

import { eventProjectStatusLabels, eventProjectSubmitSchema, type EventProjectDto, type EventProjectSubmissionDto, type Locale } from '@academy/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CertificateActions } from '@/components/certificates/CertificateActions';
import { Markdown } from '@/components/course/Markdown';
import { TextAreaField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { downloadViaApi } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { formatDate, formatDateTime } from '@/lib/format';

const statusTone: Record<EventProjectSubmissionDto['status'], Tone> = { SUBMITTED: 'info', CHANGES_REQUESTED: 'warning', GRADED: 'success' };

type Form = { repoUrl: string; demoUrl: string; extraUrl: string; notes: string };
const toForm = (s: EventProjectSubmissionDto | null): Form => ({ repoUrl: s?.repoUrl ?? '', demoUrl: s?.demoUrl ?? '', extraUrl: s?.extraUrl ?? '', notes: s?.notes ?? '' });

/**
 * The event page's final-project panel for signed-in attendees: the brief, rubric, deadline and
 * data file, the submission form (or its status, score and feedback), and the attendee's
 * certificates for the event. Renders nothing for anyone who isn't an attendee, or when the event
 * has no final project.
 */
export default function EventProjectPanel(props: { slug: string; locale: Locale }) {
  const { slug, locale } = props;
  const { t } = useI18n();
  const p = (k: string, v?: Record<string, string | number>) => t(`eventCerts.project.${k}`, v);
  const [data, setData] = useState<EventProjectDto | null>(null);
  const [form, setForm] = useState<Form>(toForm(null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<EventProjectDto>(`/events/${encodeURIComponent(slug)}/project`)
      .then((d) => {
        setData(d);
        setForm(toForm(d.submission));
      })
      // Not signed in, not an attendee, or no such event: nothing to show.
      .catch(() => setData(null));
  }, [slug]);
  useEffect(load, [load]);

  if (!data || !data.attendee || !data.enabled) return null;

  const brief = (locale === 'ar' && data.briefAr) || data.briefEn;
  const sub = data.submission;
  const deadlinePassed = data.deadline !== null && Date.now() > new Date(data.deadline).getTime();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    setError(null);
    const parsed = eventProjectSubmitSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join('.'), t('forms.errors.invalid')])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api(`/events/${encodeURIComponent(slug)}/project`, { method: 'PUT', json: parsed.data });
      setSaved(true);
      load();
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setErrors(err.fieldErrors());
      const key = err instanceof ApiError && err.code ? `eventCerts.project.errors.${err.code}` : '';
      const msg = key ? t(key) : '';
      setError(msg && msg !== key ? msg : errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function downloadData() {
    setError(null);
    try {
      await downloadViaApi(`/events/${encodeURIComponent(slug)}/project/data`, data!.data!.name);
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  return (
    <section aria-labelledby="event-project" className="flex flex-col gap-5 rounded-card border border-line bg-card p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="event-project" className="text-2xl">
          {p('title')}
        </h2>
        {data.deadline && (
          <p className={`text-sm ${deadlinePassed ? 'text-danger' : 'text-muted'}`}>{deadlinePassed && !data.open ? p('deadlinePassed') : p('deadline', { date: formatDateTime(data.deadline, locale) })}</p>
        )}
      </div>

      {brief && (
        <div dir={locale === 'ar' && data.briefAr ? 'rtl' : 'ltr'}>
          <h3 className="mb-2 text-lg">{p('brief')}</h3>
          <Markdown>{brief}</Markdown>
        </div>
      )}

      {data.data && (
        <div>
          <Button variant="secondary" onClick={downloadData}>
            {p('data')} <span dir="ltr" className="text-sm text-muted">({data.data.name})</span>
          </Button>
        </div>
      )}

      {data.rubric.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-lg">{p('rubric')}</h3>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead className="bg-muted-bg text-xs text-muted">
                <tr>
                  <th className="p-3 text-start">{p('criterion')}</th>
                  <th className="w-24 p-3 text-end">{p('points')}</th>
                  {sub?.status === 'GRADED' && <th className="w-24 p-3 text-end">{p('yourPoints')}</th>}
                </tr>
              </thead>
              <tbody>
                {data.rubric.map((c) => {
                  const desc = (locale === 'ar' && c.descriptionAr) || c.descriptionEn;
                  return (
                    <tr key={c.key} className="border-t border-line align-top">
                      <td className="p-3">
                        <p className="font-medium">{(locale === 'ar' && c.ar) || c.en}</p>
                        {desc && <p className="text-muted">{desc}</p>}
                      </td>
                      <td className="p-3 text-end tabular-nums">{c.points}</td>
                      {sub?.status === 'GRADED' && <td className="p-3 text-end tabular-nums">{sub.rubricScores[c.key] ?? '—'}</td>}
                    </tr>
                  );
                })}
                <tr className="border-t border-line font-semibold">
                  <td className="p-3">{p('total')}</td>
                  <td className="p-3 text-end tabular-nums">{data.maxScore}</td>
                  {sub?.status === 'GRADED' && <td className="p-3 text-end tabular-nums">{sub.score ?? '—'}</td>}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-sm text-muted">{data.passScore !== null ? p('passScore', { score: data.passScore, max: data.maxScore }) : p('anyGraded')}</p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-lg">{p('yourSubmission')}</h3>
          {sub && <Badge tone={statusTone[sub.status]}>{eventProjectStatusLabels[sub.status][locale]}</Badge>}
          {sub && <span className="text-sm text-muted">{p('submittedAt', { date: formatDate(sub.submittedAt, locale) })}</span>}
        </div>
        {sub?.status === 'GRADED' && sub.score !== null && <p className="font-semibold">{p('score', { score: sub.score, max: data.maxScore })}</p>}
        {sub?.feedback && (
          <Alert tone={sub.status === 'CHANGES_REQUESTED' ? 'warning' : 'info'} title={p('feedback')}>
            <p className="whitespace-pre-line">{sub.feedback}</p>
          </Alert>
        )}
        {sub?.status === 'CHANGES_REQUESTED' && <p className="text-sm text-body">{p('changesNote')}</p>}
        {sub?.status === 'GRADED' && <p className="text-sm text-muted">{p('gradedNote')}</p>}

        {data.open ? (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <TextField label={p('repoUrl')} hint={p('repoHint')} required type="url" dir="ltr" value={form.repoUrl} onChange={(v) => setForm({ ...form, repoUrl: v })} error={errors.repoUrl} maxLength={500} />
            <TextField label={p('demoUrl')} hint={p('demoHint')} type="url" dir="ltr" value={form.demoUrl} onChange={(v) => setForm({ ...form, demoUrl: v })} error={errors.demoUrl} maxLength={500} />
            <TextField label={p('extraUrl')} hint={p('extraHint')} type="url" dir="ltr" value={form.extraUrl} onChange={(v) => setForm({ ...form, extraUrl: v })} error={errors.extraUrl} maxLength={500} />
            <TextAreaField label={p('notes')} value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={3} maxLength={2000} />
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" loading={busy}>
                {sub ? p('update') : p('submit')}
              </Button>
              <p role="status" className="text-sm text-success">
                {saved ? p('saved') : ''}
              </p>
            </div>
          </form>
        ) : (
          <>
            {!sub && <p className="text-sm text-muted">{p('closed')}</p>}
            {sub && sub.status !== 'GRADED' && (
              <ul className="flex flex-col gap-1 text-sm" dir="ltr">
                {[sub.repoUrl, sub.demoUrl, sub.extraUrl].filter(Boolean).map((u) => (
                  <li key={u}>
                    <a href={u!} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">
                      {u}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
          </>
        )}
      </div>

      {data.certificates.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-lg">{p('certificates')}</h3>
          <ul className="flex flex-col gap-3">
            {data.certificates.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{t(c.kind === 'COMPLETION' ? 'eventCerts.completion' : 'eventCerts.attendance')}</p>
                  <Badge tone={c.status === 'VALID' ? 'success' : 'danger'}>{t(`certificates.status.${c.status}`)}</Badge>
                </div>
                <p className="text-sm text-muted">
                  {t('certificates.issuedOn', { date: formatDate(c.issuedAt, locale) })} · <span dir="ltr">{c.serial}</span>
                </p>
                {c.status === 'VALID' ? <CertificateActions cert={c} compact /> : <p className="text-sm text-muted">{t('certificates.revokedNote')}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
