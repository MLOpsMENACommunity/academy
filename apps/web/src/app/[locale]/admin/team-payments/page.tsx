'use client';

import {
  TEAM_PAYMENT_FIELDS,
  teamPaymentSchema,
  type TeamPayment,
  type TeamPaymentDetailDto,
  type TeamPaymentField,
  type TeamPaymentSheetResult,
  type TeamPaymentsImportResultDto,
  type TeamPaymentSummaryDto,
} from '@academy/shared';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { QuizFileError, readTeamPaymentFile } from '@/lib/quiz-file';
import { issuesToErrors } from '@/lib/zod-errors';

interface ListDto {
  enabled: boolean;
  people: TeamPaymentSummaryDto[];
}

const EMPTY: TeamPayment = { name: '', email: '', instapay: null, bank: null, vodafoneCash: null };

/** Add or edit one person. Empty boxes clear that detail. */
function PersonForm({ initial, id, onSaved, onCancel }: { initial: TeamPayment; id?: string; onSaved: (p: TeamPaymentSummaryDto) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ ...initial, instapay: initial.instapay ?? '', bank: initial.bank ?? '', vodafoneCash: initial.vodafoneCash ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = teamPaymentSchema.safeParse(v);
    if (!parsed.success) return setErrors(issuesToErrors(parsed.error.issues, t));
    setErrors({});
    setBusy(true);
    try {
      onSaved(await api<TeamPaymentSummaryDto>(id ? `/admin/team-payments/${id}` : '/admin/team-payments', { method: id ? 'PUT' : 'POST', json: parsed.data }));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t('admin.teamPayments.name')} required autoComplete="off" value={v.name} onChange={set('name')} error={errors.name} />
        <TextField label={t('admin.teamPayments.email')} required type="email" dir="ltr" autoComplete="off" value={v.email} onChange={set('email')} error={errors.email} />
        {TEAM_PAYMENT_FIELDS.map((f) => (
          <TextField key={f} label={t(`admin.teamPayments.fields.${f}`)} dir="ltr" autoComplete="off" value={v[f]} onChange={set(f)} error={errors[f]} />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy}>
          {t('admin.common.save')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t('admin.common.cancel')}
        </Button>
      </div>
    </form>
  );
}

/** The team directory spreadsheet → a preview → one import. The file never leaves the browser; only the rows do. */
function Import({ onDone }: { onDone: (r: TeamPaymentsImportResultDto) => void }) {
  const { t } = useI18n();
  const [sheet, setSheet] = useState<TeamPaymentSheetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    setError(null);
    setSheet(null);
    if (!file) return;
    try {
      const r = await readTeamPaymentFile(file);
      if (!r.headerFound) setError(t('admin.teamPayments.import.noHeader'));
      else setSheet(r);
    } catch (err) {
      setError(err instanceof QuizFileError && err.code === 'TOO_BIG' ? t('admin.assessments.upload.tooBig') : t('admin.assessments.upload.badFile'));
    }
  }

  async function send() {
    if (!sheet?.rows.length) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await api<TeamPaymentsImportResultDto>('/admin/team-payments/import', { method: 'POST', json: { rows: sheet.rows } }));
      setSheet(null);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-lg">{t('admin.teamPayments.import.title')}</h2>
      <p className="mt-1 text-sm text-muted">{t('admin.teamPayments.import.intro')}</p>
      <label className="mt-3 block">
        <span className="sr-only">{t('admin.teamPayments.import.file')}</span>
        <input
          type="file"
          accept=".xlsx,.csv"
          className="block w-full text-sm file:me-3 file:rounded-lg file:border file:border-line-button file:bg-card file:px-4 file:py-2 file:text-fg"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </label>
      {error && <Alert tone="danger" className="mt-3">{error}</Alert>}
      {sheet && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-fg">{t('admin.teamPayments.import.found', { count: sheet.rows.length })}</p>
          {sheet.errors.length > 0 && (
            <Alert tone="warning">
              <p>{t('admin.teamPayments.import.skipped', { count: sheet.errors.length })}</p>
              <ul className="mt-1 list-disc ps-5 text-sm">
                {sheet.errors.map((e) => (
                  <li key={e.row}>{t(`admin.teamPayments.import.errors.${e.reason}`, { row: e.row })}</li>
                ))}
              </ul>
            </Alert>
          )}
          <Button size="sm" loading={busy} disabled={!sheet.rows.length} onClick={send}>
            {t('admin.teamPayments.import.submit', { count: sheet.rows.length })}
          </Button>
        </div>
      )}
    </Card>
  );
}

function Person({ p, enabled, onChanged, onRemoved }: { p: TeamPaymentSummaryDto; enabled: boolean; onChanged: (p: TeamPaymentSummaryDto) => void; onRemoved: (id: string) => void }) {
  const { locale, t } = useI18n();
  const [shown, setShown] = useState<TeamPaymentDetailDto | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<'show' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<TeamPaymentField | null>(null);

  async function show(thenEdit = false) {
    setError(null);
    setBusy('show');
    try {
      const d = await api<TeamPaymentDetailDto>(`/admin/team-payments/${p.id}`);
      setShown(d);
      if (thenEdit) setEditing(true);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!window.confirm(t('admin.teamPayments.removeConfirm', { name: p.name }))) return;
    setBusy('remove');
    try {
      await api(`/admin/team-payments/${p.id}`, { method: 'DELETE' });
      onRemoved(p.id);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(null);
    }
  }

  async function copy(f: TeamPaymentField, value: string) {
    await navigator.clipboard.writeText(value).catch(() => undefined);
    setCopied(f);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold break-words text-fg">{p.name}</p>
          <p className="text-sm break-all text-muted">
            <span className="ltr-embed">{p.email}</span>
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t('admin.teamPayments.onFile')}>
            {TEAM_PAYMENT_FIELDS.filter((f) => p.has[f]).map((f) => (
              <li key={f}>
                <Badge>{t(`admin.teamPayments.fields.${f}`)}</Badge>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">{t('admin.teamPayments.updated', { date: formatDate(p.updatedAt, locale) })}</p>
        </div>
        {enabled && !editing && (
          <div className="flex flex-wrap gap-2">
            {shown ? (
              <Button size="sm" variant="secondary" onClick={() => setShown(null)}>
                {t('admin.teamPayments.hide')}
              </Button>
            ) : (
              <Button size="sm" variant="secondary" loading={busy === 'show'} onClick={() => void show()}>
                {t('admin.teamPayments.show')}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => (shown ? setEditing(true) : void show(true))}>
              {t('admin.common.edit')}
            </Button>
            <Button size="sm" variant="ghost" className="text-danger" loading={busy === 'remove'} onClick={remove}>
              {t('admin.common.delete')}
            </Button>
          </div>
        )}
      </div>
      {error && <Alert tone="danger" className="mt-3">{error}</Alert>}
      {editing && shown ? (
        <div className="mt-4">
          <PersonForm
            id={p.id}
            initial={{ name: shown.name, email: shown.email, instapay: shown.instapay, bank: shown.bank, vodafoneCash: shown.vodafoneCash }}
            onSaved={(next) => {
              setEditing(false);
              setShown(null);
              onChanged(next);
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : (
        shown && (
          <div className="mt-4 space-y-2">
            {shown.unreadable && <Alert tone="warning">{t('admin.teamPayments.unreadable')}</Alert>}
            <dl className="grid gap-2 sm:grid-cols-3">
              {TEAM_PAYMENT_FIELDS.map((f) => (
                <div key={f} className="rounded-xl border border-line p-3">
                  <dt className="text-xs text-muted">{t(`admin.teamPayments.fields.${f}`)}</dt>
                  <dd className="mt-1 flex items-center justify-between gap-2">
                    <span className="ltr-embed font-mono text-sm break-all text-fg">{shown[f] ?? '—'}</span>
                    {shown[f] && (
                      <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => void copy(f, shown[f]!)}>
                        {copied === f ? t('admin.common.copied') : t('admin.common.copy')}
                      </button>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )
      )}
    </Card>
  );
}

export default function AdminTeamPayments() {
  const { t } = useI18n();
  const [data, setData] = useState<ListDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(() => {
    api<ListDto>('/admin/team-payments')
      .then(setData)
      .catch((err: unknown) => setError(errorMessage(err, t)));
  }, [t]);
  useEffect(load, [load]);

  const people = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.people ?? []).filter((p) => !s || p.name.toLowerCase().includes(s) || p.email.includes(s));
  }, [data, q]);

  if (!data) return error ? <Alert tone="danger">{error}</Alert> : <PageSpinner />;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl">{t('admin.teamPayments.title')}</h1>
        <p className="mt-1 max-w-2xl text-muted">{t('admin.teamPayments.intro')}</p>
      </div>
      {!data.enabled && <Alert tone="warning">{t('admin.teamPayments.disabled')}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {data.enabled && (
        <>
          <Import
            onDone={(r) => {
              setNotice(t('admin.teamPayments.import.done', { created: r.created, updated: r.updated }));
              load();
            }}
          />
          {adding ? (
            <Card>
              <h2 className="mb-3 text-lg">{t('admin.teamPayments.addTitle')}</h2>
              <PersonForm
                initial={EMPTY}
                onSaved={(p) => {
                  setAdding(false);
                  setNotice(t('admin.teamPayments.saved', { name: p.name }));
                  load();
                }}
                onCancel={() => setAdding(false)}
              />
            </Card>
          ) : (
            <Button size="sm" onClick={() => setAdding(true)}>
              + {t('admin.teamPayments.add')}
            </Button>
          )}
        </>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <TextField label={t('admin.common.search')} className="w-full max-w-xs" value={q} onChange={setQ} />
        <p className="text-sm text-muted">{t('admin.teamPayments.count', { count: data.people.length })}</p>
      </div>
      {people.length ? (
        <ul className="space-y-3">
          {people.map((p) => (
            <li key={p.id}>
              <Person
                p={p}
                enabled={data.enabled}
                onChanged={(next) => {
                  setNotice(t('admin.teamPayments.saved', { name: next.name }));
                  setData((d) => d && { ...d, people: d.people.map((x) => (x.id === next.id ? next : x)) });
                }}
                onRemoved={(id) => setData((d) => d && { ...d, people: d.people.filter((x) => x.id !== id) })}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">{t('admin.teamPayments.empty')}</p>
      )}
    </div>
  );
}
