'use client';

import { eventProjectStatusLabels, validateRubricScores, type AdminEventProjectRow, type AdminEventProjectsDto, type EventProjectStatus } from '@academy/shared';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EventAdminHeader } from '@/components/admin/event-certificates/EventAdminHeader';
import { TextAreaField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { inputClass } from '@/components/ui/input';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { downloadViaApi } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { formatDate, formatDateTime } from '@/lib/format';
import { LoadingLine } from '@/components/ui/LogoLoader';

type Filter = 'all' | EventProjectStatus;
const FILTERS: Filter[] = ['all', 'SUBMITTED', 'CHANGES_REQUESTED', 'GRADED'];
const tone: Record<EventProjectStatus, Tone> = { SUBMITTED: 'info', CHANGES_REQUESTED: 'warning', GRADED: 'success' };

/** Admin → Events → event → Final projects: submissions with filters and CSV, and the grading drawer with the rubric. */
export default function EventProjectsAdmin() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const a = (k: string, v?: Record<string, string | number>) => t(`eventCerts.admin.${k}`, v);
  const [data, setData] = useState<AdminEventProjectsDto | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [grading, setGrading] = useState<AdminEventProjectRow | null>(null);

  const load = useCallback(() => {
    api<AdminEventProjectsDto>(`/admin/events/${id}/projects`)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, t)));
  }, [id, t]);
  useEffect(load, [load]);

  async function exportCsv() {
    try {
      const q = filter === 'all' ? '' : `?status=${filter}`;
      await downloadViaApi(`/admin/events/${id}/projects.csv${q}`, `event-projects-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  if (!data) return error ? <Alert tone="danger">{error}</Alert> : <LoadingLine>{t('admin.common.loading')}</LoadingLine>;
  const title = (locale === 'ar' && data.event.titleAr) || data.event.titleEn;
  const rows = data.rows.filter((r) => filter === 'all' || r.status === filter);
  const countOf: Record<Filter, number> = { all: data.rows.length, SUBMITTED: data.counts.submitted, CHANGES_REQUESTED: data.counts.changesRequested, GRADED: data.counts.graded };

  return (
    <div className="flex flex-col gap-5">
      <EventAdminHeader id={id} title={title} current="projects" />
      {!data.event.projectEnabled && <Alert tone="info">{a('projectDisabled')}</Alert>}
      {data.event.projectEnabled && data.event.rubric.length === 0 && <Alert tone="warning">{a('noRubric')}</Alert>}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-body">
        {data.event.deadline && <span>{a('deadline', { date: formatDateTime(data.event.deadline, locale) })}</span>}
        {data.event.passScore !== null && <span>{a('passScore', { score: data.event.passScore, max: data.event.maxScore })}</span>}
        <Button size="sm" variant="secondary" className="ms-auto" onClick={exportCsv}>
          {a('csv')}
        </Button>
      </div>

      <div role="group" aria-label={a('filter.label')} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`min-h-10 rounded-full border px-4 text-sm font-medium ${filter === f ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong bg-card text-body hover:bg-muted-bg'}`}
          >
            {a(`filter.${f}`)} ({countOf[f]})
          </button>
        ))}
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {grading && (
        <GradeDrawer
          key={grading.id}
          row={grading}
          project={data}
          onClose={() => setGrading(null)}
          onDone={(msg) => {
            setGrading(null);
            setNotice(msg);
            load();
          }}
        />
      )}

      <ul className="flex flex-col gap-2">
        {rows.length === 0 && <li className="rounded-card border border-line bg-card p-4 text-center text-muted">{a('noProjects')}</li>}
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-card border border-line bg-card p-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{r.name}</p>
                <Badge tone={tone[r.status]}>{eventProjectStatusLabels[r.status][locale]}</Badge>
                {r.score !== null && (
                  <span className="text-sm tabular-nums">
                    {r.score}/{data.event.maxScore}
                  </span>
                )}
                {r.completionEligible && <Badge tone="success">{a('eligible')}</Badge>}
                {r.completion && <Badge tone={r.completion.revokedAt ? 'danger' : 'primary'}>{t('eventCerts.completion')}</Badge>}
              </div>
              <p className="truncate text-xs text-muted" dir="ltr">
                {r.email}
              </p>
              <ul className="mt-1 flex flex-col gap-0.5 text-sm" dir="ltr">
                {[r.repoUrl, r.demoUrl, r.extraUrl].filter(Boolean).map((u) => (
                  <li key={u} className="truncate">
                    <a href={u!} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                      {u}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted">{t('eventCerts.project.submittedAt', { date: formatDate(r.submittedAt, locale) })}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setGrading(r)} aria-label={`${a('grade')}: ${r.name}`}>
              {a('grade')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Points per criterion (0..points), feedback, then Save grade or Ask for changes. */
function GradeDrawer({ row, project, onDone, onClose }: { row: AdminEventProjectRow; project: AdminEventProjectsDto; onDone: (msg: string) => void; onClose: () => void }) {
  const { locale, t } = useI18n();
  const a = (k: string, v?: Record<string, string | number>) => t(`eventCerts.admin.${k}`, v);
  const rubric = project.event.rubric;
  const [scores, setScores] = useState<Record<string, string>>(() => Object.fromEntries(rubric.map((c) => [c.key, row.rubricScores[c.key] === undefined ? '' : String(row.rubricScores[c.key])])));
  const [feedback, setFeedback] = useState(row.feedback);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<EventProjectStatus | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const numeric = Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, v.trim() === '' ? null : Number(v)]));
  const preview = validateRubricScores(rubric, numeric, false);
  const total = preview.ok ? preview.total : null;

  async function save(status: 'GRADED' | 'CHANGES_REQUESTED') {
    setError(null);
    const check = validateRubricScores(rubric, numeric, status === 'GRADED');
    if (!check.ok) {
      setErrors(Object.fromEntries(check.errors.map((e) => [e.key, e.message])));
      return;
    }
    if (status === 'CHANGES_REQUESTED' && feedback.trim().length < 3) {
      setErrors({ feedback: a('feedbackHint') });
      return;
    }
    setErrors({});
    setBusy(status);
    try {
      await api(`/admin/event-projects/${row.id}/grade`, { method: 'POST', json: { status, rubricScores: check.scores, feedback } });
      onDone(a(status === 'GRADED' ? 'graded' : 'changesRequested'));
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) setErrors(Object.fromEntries(err.errors.map((e) => [e.path.replace(/^rubricScores\./, ''), e.message])));
      setError(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="grade-heading" className="flex flex-col gap-4 rounded-card border border-primary/40 bg-card p-4 sm:p-5">
      <h3 id="grade-heading" ref={heading} tabIndex={-1} className="text-lg focus:outline-none">
        {a('gradeTitle', { name: row.name })}
      </h3>
      <div>
        <p className="text-sm font-medium">{a('links')}</p>
        <ul className="flex flex-col gap-0.5 text-sm" dir="ltr">
          {[row.repoUrl, row.demoUrl, row.extraUrl].filter(Boolean).map((u) => (
            <li key={u} className="break-all">
              <a href={u!} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                {u}
              </a>
            </li>
          ))}
        </ul>
      </div>
      {row.notes && (
        <div>
          <p className="text-sm font-medium">{a('studentNotes')}</p>
          <p className="text-sm whitespace-pre-line text-body">{row.notes}</p>
        </div>
      )}
      {rubric.length > 0 && (
        <div className="flex flex-col gap-3">
          {rubric.map((c) => {
            const inputId = `score-${c.key}`;
            const desc = (locale === 'ar' && c.descriptionAr) || c.descriptionEn;
            return (
              <div key={c.key} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                <label htmlFor={inputId} className="flex-1 text-sm">
                  <span className="font-medium">{(locale === 'ar' && c.ar) || c.en}</span>
                  {desc && <span className="block text-muted">{desc}</span>}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={inputId}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={c.points}
                    step={1}
                    value={scores[c.key] ?? ''}
                    onChange={(e) => setScores({ ...scores, [c.key]: e.target.value })}
                    aria-invalid={errors[c.key] ? true : undefined}
                    aria-describedby={errors[c.key] ? `${inputId}-err` : undefined}
                    className={`${inputClass} w-24 tabular-nums`}
                  />
                  <span className="text-sm text-muted">{a('pointsOf', { points: c.points })}</span>
                </div>
                {errors[c.key] && (
                  <p id={`${inputId}-err`} className="text-sm text-danger">
                    {errors[c.key]}
                  </p>
                )}
              </div>
            );
          })}
          <p className="font-semibold tabular-nums">
            {t('eventCerts.project.total')}: {total ?? '—'}/{project.event.maxScore}
          </p>
        </div>
      )}
      <TextAreaField label={a('feedback')} hint={a('feedbackHint')} value={feedback} onChange={setFeedback} rows={4} maxLength={5000} error={errors.feedback} />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => save('GRADED')} loading={busy === 'GRADED'} disabled={busy !== null}>
          {a('saveGrade')}
        </Button>
        <Button variant="secondary" onClick={() => save('CHANGES_REQUESTED')} loading={busy === 'CHANGES_REQUESTED'} disabled={busy !== null}>
          {a('requestChanges')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {a('cancel')}
        </Button>
      </div>
    </section>
  );
}
