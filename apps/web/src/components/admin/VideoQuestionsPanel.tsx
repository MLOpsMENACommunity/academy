'use client';

import {
  CHECKPOINT_MAX_PER_LESSON,
  CHECKPOINT_MIN_GAP_SEC,
  formatVideoTime,
  type AdminLessonCheckpointsDto,
  type CheckpointSheetError,
  type CheckpointSheetResult,
} from '@academy/shared';
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { downloadBlob } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { checkpointTemplate, QuizFileError, readCheckpointFile } from '@/lib/quiz-file';

interface Preview extends CheckpointSheetResult {
  file: string;
}

/**
 * Self-paced courses, Sessions tab: the questions that pause each lesson's video. They come from
 * a spreadsheet (read in this browser, previewed, then saved): each lesson in the file gets exactly
 * its rows. Below, every lesson with questions, how many students got each right, and "Remove".
 */
export function VideoQuestionsPanel({ courseId, lessonTitles }: { courseId: string; lessonTitles: Map<number, string> }) {
  const { t, locale } = useI18n();
  const v = (k: string, p?: Record<string, string | number>) => t(`admin.videoQuestions.${k}`, p);
  const headingId = useId();
  const previewRef = useRef<HTMLDivElement>(null);
  const [lessons, setLessons] = useState<AdminLessonCheckpointsDto[] | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const base = `/admin/courses/${courseId}/checkpoints`;

  const load = useCallback(() => {
    api<AdminLessonCheckpointsDto[]>(base)
      .then(setLessons)
      .catch((err) => setError(errorMessage(err, t)));
  }, [base, t]);
  useEffect(load, [load]);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    setPreview(null);
    setError(null);
    setNotice(null);
    if (!f) return;
    setBusy(true);
    try {
      setPreview({ ...(await readCheckpointFile(f)), file: f.name });
      requestAnimationFrame(() => previewRef.current?.focus());
    } catch (err) {
      setError(t(err instanceof QuizFileError && err.code === 'TOO_BIG' ? 'admin.assessments.upload.tooBig' : 'admin.assessments.upload.badFile'));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!preview) return;
    const replacing = preview.lessons.filter((l) => lessons?.some((x) => x.lesson === l.lesson));
    if (replacing.length && !window.confirm(v('replaceConfirm', { lessons: replacing.map((l) => l.lesson).join(', ') }))) return;
    setBusy(true);
    setError(null);
    try {
      setLessons(await api<AdminLessonCheckpointsDto[]>(base, { method: 'PUT', json: { lessons: preview.lessons } }));
      setNotice(v('saved', { count: preview.lessons.reduce((n, l) => n + l.checkpoints.length, 0), lessons: preview.lessons.length }));
      setPreview(null);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function remove(l: AdminLessonCheckpointsDto) {
    if (!window.confirm(v('removeConfirm', { lesson: l.lesson }))) return;
    setBusy(true);
    setError(null);
    try {
      setLessons(await api<AdminLessonCheckpointsDto[]>(`${base}/${l.sessionId}`, { method: 'DELETE' }));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  const message = (e: CheckpointSheetError) => v(`errors.${e.code}`, e.params);
  const unknown = preview?.lessons.filter((l) => !lessonTitles.has(l.lesson)).map((l) => l.lesson) ?? [];
  const canSave = Boolean(preview && preview.errors.length === 0 && preview.lessons.length > 0 && unknown.length === 0);

  return (
    <Card className="mt-6">
      <section aria-labelledby={headingId} className="flex flex-col gap-3">
        <h3 id={headingId} className="text-lg font-semibold">
          {v('title')}
        </h3>
        <p className="max-w-3xl text-sm text-muted">{v('intro', { max: CHECKPOINT_MAX_PER_LESSON, gap: CHECKPOINT_MIN_GAP_SEC })}</p>
        <p className="max-w-3xl text-xs text-muted">{v('columns')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line-button bg-card px-4 text-sm font-medium hover:bg-hover-bg focus-within:outline-2 focus-within:outline-primary">
            {busy ? t('admin.assessments.upload.reading') : t('admin.assessments.upload.choose')}
            <input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="sr-only" disabled={busy} onChange={(e) => void onFile(e)} />
          </label>
          <Button type="button" size="sm" variant="secondary" onClick={() => downloadBlob(checkpointTemplate('xlsx'), 'video-questions-template.xlsx')}>
            ⬇ {t('admin.assessments.upload.templateXlsx')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => downloadBlob(checkpointTemplate('csv'), 'video-questions-template.csv')}>
            ⬇ {t('admin.assessments.upload.templateCsv')}
          </Button>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}

        {preview && (
          <div ref={previewRef} tabIndex={-1} className="flex flex-col gap-3 focus:outline-none" aria-live="polite">
            <p className="text-sm font-semibold text-fg">
              <span className="ltr-embed">{t('admin.assessments.upload.previewTitle', { file: preview.file })}</span>
            </p>
            {preview.errors.length > 0 ? (
              <Alert tone="danger">
                <p>{t('admin.assessments.upload.errorCount', { count: preview.errors.length })}</p>
                <ul className="mt-2 list-disc space-y-1 ps-5">
                  {preview.errors.slice(0, 50).map((e) => (
                    <li key={`${e.row}-${e.code}`}>
                      <span className="font-semibold">
                        {t('admin.assessments.upload.row')} {e.row}:
                      </span>{' '}
                      {message(e)}
                    </li>
                  ))}
                </ul>
              </Alert>
            ) : unknown.length > 0 ? (
              <Alert tone="danger">{v('unknownLessons', { lessons: unknown.join(', ') })}</Alert>
            ) : (
              <Alert tone="success">{v('found', { count: preview.count, lessons: preview.lessons.length })}</Alert>
            )}
            {preview.lessons.map((l) => (
              <LessonTable key={l.lesson} lesson={l.lesson} title={lessonTitles.get(l.lesson)} checkpoints={l.checkpoints} />
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={!canSave || busy} onClick={() => void save()}>
                {v('save')}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setPreview(null)}>
                {t('admin.assessments.upload.cancel')}
              </Button>
            </div>
          </div>
        )}

        <h4 className="mt-2 text-sm font-semibold text-fg">{v('current')}</h4>
        {lessons === null ? (
          <p className="text-sm text-muted">{t('admin.common.loading')}</p>
        ) : lessons.length === 0 ? (
          <p className="text-sm text-muted">{v('none')}</p>
        ) : (
          lessons.map((l) => (
            <div key={l.sessionId} className="flex flex-col gap-2">
              <LessonTable lesson={l.lesson} title={(locale === 'ar' && l.titleAr) || l.titleEn} checkpoints={l.checkpoints} stats />
              <Button type="button" size="sm" variant="ghost" className="self-start" disabled={busy} onClick={() => void remove(l)}>
                {v('remove', { lesson: l.lesson })}
              </Button>
            </div>
          ))
        )}
      </section>
    </Card>
  );
}

function LessonTable({
  lesson,
  title,
  checkpoints,
  stats,
}: {
  lesson: number;
  title?: string;
  checkpoints: { atSec: number; prompt: string; options: { label: string; correct: boolean }[]; answered?: number; wrong?: number }[];
  stats?: boolean;
}) {
  const { t } = useI18n();
  const v = (k: string, p?: Record<string, string | number>) => t(`admin.videoQuestions.${k}`, p);
  return (
    <div className="overflow-auto rounded-xl border border-line bg-card">
      <p className="border-b border-line bg-muted-bg px-3 py-2 text-sm font-semibold">
        {v('lesson', { n: lesson })}
        {title && <span dir="auto"> · {title}</span>}
      </p>
      <table className="w-full min-w-[36rem] text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th className="p-2 text-start">{v('at')}</th>
            <th className="p-2 text-start">{t('admin.assessments.upload.question')}</th>
            <th className="p-2 text-start">{t('admin.assessments.upload.answers')}</th>
            {stats && <th className="p-2 text-start">{v('stats')}</th>}
          </tr>
        </thead>
        <tbody>
          {checkpoints.map((c, i) => (
            <tr key={i} className="border-t border-line align-top">
              <td className="p-2 tabular-nums">
                <span className="ltr-embed">{formatVideoTime(c.atSec)}</span>
              </td>
              <td className="p-2" dir="auto">
                {c.prompt}
              </td>
              <td className="p-2">
                <ul className="space-y-0.5">
                  {c.options.map((o, j) => (
                    <li key={j} dir="auto" className={o.correct ? 'font-semibold text-success' : ''}>
                      {o.correct ? '✓ ' : '· '}
                      {o.label}
                    </li>
                  ))}
                </ul>
              </td>
              {stats && <td className="p-2 whitespace-nowrap">{v('statsValue', { answered: c.answered ?? 0, wrong: c.wrong ?? 0 })}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
