'use client';

import {
  PLACEMENT_DOMAIN_INFO,
  PLACEMENT_DOMAINS,
  PLACEMENT_LEVELS,
  PLACEMENT_MIN_PER_LEVEL,
  PLACEMENT_SHEET_MAX_ROWS,
  placementLevelKey,
  placementLevelLabels,
  placementSheetRows,
  writeXlsx,
  type AdminPlacementOverviewDto,
  type AdminPlacementQuestionDto,
  type PlacementDomain,
  type PlacementImportResultDto,
  type PlacementSheetError,
  type PlacementSheetResult,
} from '@academy/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { RadioGroup, SelectField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { downloadBlob } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { placementTemplate, QuizFileError, readPlacementFile } from '@/lib/quiz-file';

interface Preview extends PlacementSheetResult {
  file: string;
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Admin → Placement: the placement test's question bank. Questions are uploaded from a spreadsheet
 * (one per row, with a domain and a level) and edited by exporting the bank, changing it in Excel and
 * uploading it back with "replace". A domain opens to students once every level has enough questions.
 */
export default function AdminPlacement() {
  const { locale, t } = useI18n();
  const p = (k: string, v?: Record<string, string | number>) => t(`admin.placement.${k}`, v);
  const domainName = (d: PlacementDomain) => PLACEMENT_DOMAIN_INFO[d].label[locale];
  const levelName = (l: number) => placementLevelLabels[placementLevelKey(l)][locale];

  const [overview, setOverview] = useState<AdminPlacementOverviewDto | null>(null);
  const [domain, setDomain] = useState<PlacementDomain>('NLP_LLMS');
  const [questions, setQuestions] = useState<AdminPlacementQuestionDto[] | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mode, setMode] = useState<'ADD' | 'REPLACE'>('ADD');
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Loads for `domain`; a reply for a domain no longer selected is dropped (switching quickly).
  const current = useRef(domain);
  current.current = domain;
  const load = useCallback(async () => {
    const asked = domain;
    try {
      const [o, q] = await Promise.all([
        api<AdminPlacementOverviewDto>('/admin/placement'),
        api<AdminPlacementQuestionDto[]>(`/admin/placement/questions?domain=${asked}`),
      ]);
      if (current.current !== asked) return;
      setOverview(o);
      setQuestions(q);
      setError(null);
    } catch (err) {
      if (current.current === asked) setError(errorMessage(err, t));
    }
  }, [domain, t]);

  useEffect(() => {
    setQuestions(null);
    void load();
  }, [load]);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    setPreview(null);
    setError(null);
    setDone(null);
    if (!f) return;
    setReading(true);
    try {
      setPreview({ ...(await readPlacementFile(f)), file: f.name });
    } catch (err) {
      setError(
        err instanceof QuizFileError
          ? t(
              err.code === 'TOO_BIG'
                ? 'admin.assessments.upload.tooBig'
                : 'admin.assessments.upload.badFile',
            )
          : errorMessage(err, t),
      );
    } finally {
      setReading(false);
    }
  }

  const previewDomains = useMemo(() => {
    const counts = new Map<PlacementDomain, number>();
    for (const q of preview?.questions ?? []) counts.set(q.domain, (counts.get(q.domain) ?? 0) + 1);
    return [...counts.entries()];
  }, [preview]);

  async function save() {
    if (!preview) return;
    if (
      mode === 'REPLACE' &&
      !window.confirm(
        p('replaceConfirm', { domains: previewDomains.map(([d]) => domainName(d)).join(', ') }),
      )
    )
      return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<PlacementImportResultDto>('/admin/placement/import', {
        method: 'POST',
        json: { mode, questions: preview.questions },
      });
      setPreview(null);
      setDone(p('imported', { added: r.added, removed: r.removed }));
      await load();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function exportBank() {
    setError(null);
    try {
      const all = await api<AdminPlacementQuestionDto[]>('/admin/placement/questions');
      downloadBlob(
        new Blob([writeXlsx(placementSheetRows(all), 'Placement questions') as BlobPart], {
          type: XLSX_TYPE,
        }),
        'placement-questions.xlsx',
      );
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  async function toggle(q: AdminPlacementQuestionDto) {
    try {
      const next = await api<AdminPlacementQuestionDto>(`/admin/placement/questions/${q.id}`, {
        method: 'PATCH',
        json: { active: !q.active },
      });
      setQuestions((list) => list?.map((x) => (x.id === q.id ? next : x)) ?? null);
      setOverview(await api<AdminPlacementOverviewDto>('/admin/placement'));
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  async function remove(q: AdminPlacementQuestionDto) {
    if (!window.confirm(p('deleteConfirm'))) return;
    try {
      await api(`/admin/placement/questions/${q.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  const rowError = (e: PlacementSheetError) =>
    e.code === 'BAD_DOMAIN' || e.code === 'BAD_LEVEL' || e.code === 'BAD_ACTIVE'
      ? p(`errors.${e.code}`, e.params)
      : t(`admin.assessments.upload.errors.${e.code}`, e.params);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl">{p('pageTitle')}</h1>
        <p className="mt-1 max-w-3xl text-muted">
          {p('pageIntro', { min: PLACEMENT_MIN_PER_LEVEL })}
        </p>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {done && <Alert tone="success">{done}</Alert>}

      <Card>
        <h2 className="text-lg">{p('coverageTitle')}</h2>
        <div className="mt-3 overflow-x-auto rounded-card border border-line">
          <table className="w-full text-sm">
            <thead className="bg-muted-bg text-muted">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{p('domain')}</th>
                {PLACEMENT_LEVELS.map((l) => (
                  <th key={l} className="px-3 py-2 text-start font-medium">
                    {levelName(l)}
                  </th>
                ))}
                <th className="px-3 py-2 text-start font-medium">{p('inactive')}</th>
                <th className="px-3 py-2 text-start font-medium">{p('status')}</th>
              </tr>
            </thead>
            <tbody>
              {overview?.domains.map((d) => (
                <tr key={d.domain} className="border-t border-line">
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-medium text-primary hover:underline"
                      onClick={() => setDomain(d.domain)}
                    >
                      {domainName(d.domain)}
                    </button>
                  </td>
                  {d.byLevel.map((n, i) => (
                    <td
                      key={i}
                      className={`px-3 py-2 tabular-nums ${n < PLACEMENT_MIN_PER_LEVEL ? 'text-warning' : ''}`}
                    >
                      {n}
                    </td>
                  ))}
                  <td className="px-3 py-2 tabular-nums text-muted">{d.inactive}</td>
                  <td className="px-3 py-2">
                    {d.ready ? (
                      <Badge tone="success">{p('ready')}</Badge>
                    ) : (
                      <Badge tone="warning">{p('notReady')}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg">{p('uploadTitle')}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          {p('uploadIntro', { max: PLACEMENT_SHEET_MAX_ROWS })}
        </p>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          {p('columns', { domains: PLACEMENT_DOMAINS.join(', ') })}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line-button bg-card px-4 text-sm font-medium hover:bg-hover-bg">
            {reading ? t('admin.assessments.upload.reading') : t('admin.assessments.upload.choose')}
            <input
              type="file"
              accept={`.xlsx,.csv,${XLSX_TYPE},text/csv`}
              className="sr-only"
              disabled={reading || busy}
              onChange={(e) => void onFile(e)}
            />
          </label>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => downloadBlob(placementTemplate('xlsx'), 'placement-template.xlsx')}
          >
            {t('admin.assessments.upload.templateXlsx')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => void exportBank()}>
            {p('export')}
          </Button>
        </div>

        {preview && (
          <div className="mt-4 flex flex-col gap-3">
            <p className="text-sm font-medium">
              {t('admin.assessments.upload.previewTitle', { file: preview.file })}
            </p>
            {preview.errors.length ? (
              <>
                <Alert tone="danger">
                  {t('admin.assessments.upload.errorCount', { count: preview.errors.length })}
                </Alert>
                <ul className="max-h-80 overflow-auto rounded-xl border border-line text-sm">
                  {preview.errors.map((e, i) => (
                    <li
                      key={`${e.row}-${i}`}
                      className="border-b border-line-soft px-3 py-2 last:border-0"
                    >
                      {t('admin.assessments.upload.row')} {e.row}: {rowError(e)}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <Alert tone="success">
                  {t('admin.assessments.upload.found', { count: preview.questions.length })}
                </Alert>
                <ul className="text-sm">
                  {previewDomains.map(([d, n]) => (
                    <li key={d}>
                      {domainName(d)}: {n}
                    </li>
                  ))}
                </ul>
                <RadioGroup
                  legend={p('modeLegend')}
                  required
                  value={mode}
                  onChange={(v) => setMode(v as 'ADD' | 'REPLACE')}
                  options={[
                    { value: 'ADD', label: p('modeAdd') },
                    {
                      value: 'REPLACE',
                      label: p('modeReplace'),
                      description: p('modeReplaceHint'),
                    },
                  ]}
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" loading={busy} onClick={() => void save()}>
                    {p('save')}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setPreview(null)}>
                    {t('common.cancel')}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg">{p('questionsTitle')}</h2>
          <div className="w-64 max-w-full">
            <SelectField
              label={p('domain')}
              value={domain}
              onChange={(v) => v && setDomain(v as PlacementDomain)}
              options={PLACEMENT_DOMAINS.map((d) => ({ value: d, label: domainName(d) }))}
              required
              hideOptional
            />
          </div>
        </div>
        {questions === null ? null : questions.length === 0 ? (
          <p className="mt-4 rounded-card border border-dashed border-line-strong/50 p-8 text-center text-muted">
            {p('empty')}
          </p>
        ) : (
          <ol className="mt-4 space-y-3">
            {questions.map((q) => (
              <li
                key={q.id}
                className={`rounded-xl border border-line p-3 ${q.active ? '' : 'opacity-60'}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="info">{levelName(q.level)}</Badge>
                  {q.subtopic && <Badge>{q.subtopic}</Badge>}
                  {!q.active && <Badge tone="warning">{p('off')}</Badge>}
                </div>
                <p className="mt-2 whitespace-pre-wrap font-medium" dir="ltr">
                  {q.promptEn}
                </p>
                <ul className="mt-1 text-sm" dir="ltr">
                  {q.options.map((o, i) => (
                    <li key={i} className={o.correct ? 'font-medium text-success' : 'text-muted'}>
                      {o.correct ? '✓ ' : '· '}
                      {o.labelEn}
                    </li>
                  ))}
                </ul>
                {q.explanationEn && (
                  <p className="mt-1 text-xs text-muted" dir="ltr">
                    {q.explanationEn}
                  </p>
                )}
                <div className="mt-2 flex gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => void toggle(q)}>
                    {q.active ? p('turnOff') : p('turnOn')}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => void remove(q)}>
                    {p('delete')}
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
