'use client';

import {
  certificatePath,
  eventProjectStatusLabels,
  MAX_BULK_EVENT_CERTIFICATES,
  type EventCertificateRosterDto,
  type EventCertificateRosterRow,
  type EventCertificateSummary,
  type EventIssueResultDto,
} from '@academy/shared';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { EventAdminHeader } from '@/components/admin/event-certificates/EventAdminHeader';
import { SelectField, TextAreaField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { downloadViaApi } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { LoadingLine } from '@/components/ui/LogoLoader';

type Kind = 'ATTENDANCE' | 'COMPLETION';
type Action = { row: EventCertificateRosterRow; cert: EventCertificateSummary; kind: 'revoke' | 'reissue' };

/** Admin → Events → event → Certificates: every attendee with their certificates; send all, selected or one; revoke and re-issue; CSV. */
export default function EventCertificatesAdmin() {
  const { locale, t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const a = (k: string, v?: Record<string, string | number>) => t(`eventCerts.admin.${k}`, v);
  const [data, setData] = useState<EventCertificateRosterDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>('ATTENDANCE');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmAll, setConfirmAll] = useState<{ kind: Kind; count: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<Action | null>(null);

  const load = useCallback(() => {
    api<EventCertificateRosterDto>(`/admin/events/${id}/certificates`)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, t)));
  }, [id, t]);
  useEffect(load, [load]);

  const certOf = (r: EventCertificateRosterRow, k: Kind) => (k === 'ATTENDANCE' ? r.attendance : r.completion);
  const issuable = (r: EventCertificateRosterRow) => !certOf(r, kind) && (kind === 'ATTENDANCE' || r.completionEligible);

  function summary(r: EventIssueResultDto): string {
    const count = (o: string) => r.results.filter((x) => x.outcome === o).length;
    return [a('outcome.ISSUED', { count: r.issued }), ...(['ALREADY_ISSUED', 'REVOKED', 'NOT_ATTENDEE', 'NOT_ELIGIBLE', 'NO_NAME'] as const).filter((o) => count(o) > 0).map((o) => a(`outcome.${o}`, { count: count(o) }))].join(' ');
  }

  async function send(body: { kind: Kind; all?: boolean; attendanceIds?: string[] }) {
    setConfirmAll(null);
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const total: EventIssueResultDto = { results: [], issued: 0 };
      if (body.all) {
        const r = await api<EventIssueResultDto>(`/admin/events/${id}/certificates`, { method: 'POST', json: { kind: body.kind, all: true } });
        total.results.push(...r.results);
        total.issued += r.issued;
      } else {
        const ids = body.attendanceIds ?? [];
        for (let i = 0; i < ids.length; i += MAX_BULK_EVENT_CERTIFICATES) {
          const r = await api<EventIssueResultDto>(`/admin/events/${id}/certificates`, { method: 'POST', json: { kind: body.kind, attendanceIds: ids.slice(i, i + MAX_BULK_EVENT_CERTIFICATES) } });
          total.results.push(...r.results);
          total.issued += r.issued;
        }
      }
      setNotice(summary(total));
      setSelected(new Set());
      load();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    try {
      await downloadViaApi(`/admin/events/${id}/certificates.csv`, `event-certificates-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  if (!data) return error ? <Alert tone="danger">{error}</Alert> : <LoadingLine>{t('admin.common.loading')}</LoadingLine>;
  const title = (locale === 'ar' && data.event.titleAr) || data.event.titleEn;
  const kindLabel = (k: Kind) => t(k === 'ATTENDANCE' ? 'eventCerts.attendance' : 'eventCerts.completion');
  const pendingAll = (k: Kind) => data.rows.filter((r) => !certOf(r, k) && (k === 'ATTENDANCE' || r.completionEligible)).length;
  const chosen = data.rows.filter((r) => selected.has(r.attendanceId) && issuable(r));

  const certCell = (r: EventCertificateRosterRow, k: Kind) => {
    const c = certOf(r, k);
    if (!c) {
      if (k === 'COMPLETION' && !r.completionEligible) return <span className="text-muted">—</span>;
      return (
        <Button size="sm" variant="secondary" onClick={() => send({ kind: k, attendanceIds: [r.attendanceId] })} disabled={busy} aria-label={`${a('sendOne')} ${kindLabel(k)}: ${r.name}`}>
          {a('sendOne')}
        </Button>
      );
    }
    return (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={c.revokedAt ? 'danger' : 'success'}>{t(`certificates.status.${c.revokedAt ? 'REVOKED' : 'VALID'}`)}</Badge>
        <a href={certificatePath(locale, c.serial)} target="_blank" rel="noreferrer" className="text-xs text-primary underline" dir="ltr">
          {c.serial}
        </a>
        <span className="text-xs text-muted">{formatDate(c.issuedAt, locale)}</span>
        {c.revokeReason && <span className="text-xs text-danger">{c.revokeReason}</span>}
        <div className="flex flex-wrap gap-1">
          {!c.revokedAt && (
            <Button size="sm" variant="ghost" onClick={() => setAction({ row: r, cert: c, kind: 'revoke' })} aria-label={`${a('revoke')}: ${r.name}`}>
              {a('revoke')}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setAction({ row: r, cert: c, kind: 'reissue' })} aria-label={`${a('reissue')}: ${r.name}`}>
            {a('reissue')}
          </Button>
        </div>
      </div>
    );
  };

  const project = (r: EventCertificateRosterRow) =>
    r.project ? (
      <span className="flex flex-col items-start gap-1">
        <Badge tone={r.project.status === 'GRADED' ? 'success' : r.project.status === 'CHANGES_REQUESTED' ? 'warning' : 'info'}>{eventProjectStatusLabels[r.project.status][locale]}</Badge>
        {r.project.score !== null && (
          <span className="text-xs tabular-nums">
            {r.project.score}/{data.event.maxScore}
            {r.completionEligible && ` · ${a('eligible')}`}
          </span>
        )}
      </span>
    ) : (
      <span className="text-muted">{data.event.projectEnabled ? a('noProject') : '—'}</span>
    );

  const check = (r: EventCertificateRosterRow) =>
    issuable(r) ? (
      <input
        type="checkbox"
        className="size-5 accent-[var(--brand-primary)]"
        checked={selected.has(r.attendanceId)}
        onChange={(e) =>
          setSelected((s) => {
            const n = new Set(s);
            if (e.target.checked) n.add(r.attendanceId);
            else n.delete(r.attendanceId);
            return n;
          })
        }
        aria-label={`${a('select')}: ${r.name}`}
      />
    ) : null;

  return (
    <div className="flex flex-col gap-5">
      <EventAdminHeader id={id} title={title} current="certificates" />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-body">
        <span>
          {a('counts', { attendees: data.counts.attendees, attendance: data.counts.attendanceIssued, eligible: data.counts.completionEligible, completion: data.counts.completionIssued })}
        </span>
        {data.counts.revoked > 0 && <span>{a('revokedCount', { count: data.counts.revoked })}</span>}
        <Button size="sm" variant="secondary" className="ms-auto" onClick={exportCsv}>
          {a('csv')}
        </Button>
      </div>

      <div className="flex flex-col gap-3 rounded-card border border-line bg-card p-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setConfirmAll({ kind: 'ATTENDANCE', count: pendingAll('ATTENDANCE') })} disabled={busy || pendingAll('ATTENDANCE') === 0}>
            {a('sendAllAttendance')} ({pendingAll('ATTENDANCE')})
          </Button>
          {data.event.projectEnabled && (
            <Button variant="secondary" onClick={() => setConfirmAll({ kind: 'COMPLETION', count: pendingAll('COMPLETION') })} disabled={busy || pendingAll('COMPLETION') === 0}>
              {a('sendAllCompletion')} ({pendingAll('COMPLETION')})
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          {data.event.projectEnabled && (
            <SelectField
              label={a('kind')}
              value={kind}
              onChange={(v) => {
                setKind((v as Kind) ?? 'ATTENDANCE');
                setSelected(new Set());
              }}
              options={[
                { value: 'ATTENDANCE', label: kindLabel('ATTENDANCE') },
                { value: 'COMPLETION', label: kindLabel('COMPLETION') },
              ]}
            />
          )}
          <Button variant="secondary" onClick={() => send({ kind, attendanceIds: chosen.map((r) => r.attendanceId) })} disabled={!chosen.length} loading={busy}>
            {a('sendSelected', { count: chosen.length })}
          </Button>
        </div>
      </div>

      {confirmAll && (
        <Alert tone="warning" title={a('confirmAll', { kind: kindLabel(confirmAll.kind), count: confirmAll.count })}>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => send({ kind: confirmAll.kind, all: true })} loading={busy}>
              {a('confirm')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setConfirmAll(null)}>
              {a('cancel')}
            </Button>
          </div>
        </Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {action && (
        <ActionPanel
          key={`${action.kind}-${action.cert.id}`}
          action={action}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            setNotice(a('done'));
            load();
          }}
        />
      )}

      {/* Phones: one card per attendee. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {data.rows.length === 0 && <li className="rounded-card border border-line bg-card p-4 text-center text-muted">{a('none')}</li>}
        {data.rows.map((r) => (
          <li key={r.attendanceId} className={`flex flex-col gap-3 rounded-card border border-line p-4 ${selected.has(r.attendanceId) ? 'bg-primary-soft' : 'bg-card'}`}>
            <div className="flex items-start gap-3">
              {check(r)}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{r.name}</p>
                <p className="truncate text-xs text-muted" dir="ltr">
                  {r.email}
                </p>
                {r.headline && <p className="text-xs text-muted">{r.headline}</p>}
              </div>
            </div>
            {data.event.projectEnabled && <div>{project(r)}</div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs text-muted">{kindLabel('ATTENDANCE')}</p>
                {certCell(r, 'ATTENDANCE')}
              </div>
              {data.event.projectEnabled && (
                <div>
                  <p className="mb-1 text-xs text-muted">{kindLabel('COMPLETION')}</p>
                  {certCell(r, 'COMPLETION')}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-card border border-line bg-card md:block">
        <table className="w-full min-w-[48rem] text-sm">
          <thead className="bg-muted-bg text-xs text-muted">
            <tr>
              <th className="w-10 p-3 text-start">
                <span className="sr-only">{a('select')}</span>
              </th>
              <th className="p-3 text-start">{a('attendee')}</th>
              {data.event.projectEnabled && <th className="p-3 text-start">{a('projectCol')}</th>}
              <th className="p-3 text-start">{kindLabel('ATTENDANCE')}</th>
              {data.event.projectEnabled && <th className="p-3 text-start">{kindLabel('COMPLETION')}</th>}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted">
                  {a('none')}
                </td>
              </tr>
            )}
            {data.rows.map((r) => (
              <tr key={r.attendanceId} className={`border-t border-line align-top ${selected.has(r.attendanceId) ? 'bg-primary-soft' : ''}`}>
                <td className="p-3">{check(r)}</td>
                <td className="p-3">
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-xs text-muted" dir="ltr">
                    {r.email}
                  </p>
                  {r.headline && <p className="text-xs text-muted">{r.headline}</p>}
                </td>
                {data.event.projectEnabled && <td className="p-3">{project(r)}</td>}
                <td className="p-3">{certCell(r, 'ATTENDANCE')}</td>
                {data.event.projectEnabled && <td className="p-3">{certCell(r, 'COMPLETION')}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Revoke (with a reason) or re-issue one certificate. */
function ActionPanel({ action, onDone, onClose }: { action: Action; onDone: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const a = (k: string, v?: Record<string, string | number>) => t(`eventCerts.admin.${k}`, v);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const revoke = action.kind === 'revoke';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (revoke && reason.trim().length < 3) {
      setError(a('reasonRequired'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/event-certificates/${action.cert.id}/${action.kind}`, { method: 'POST', json: revoke ? { reason } : {} });
      onDone();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`flex flex-col gap-3 rounded-card border p-4 sm:p-5 ${revoke ? 'border-danger/40 bg-danger-soft/40' : 'border-primary/40 bg-card'}`}>
      <h3 ref={heading} tabIndex={-1} className="text-lg focus:outline-none">
        {a(revoke ? 'revokeTitle' : 'reissueTitle', { name: action.row.name })}
      </h3>
      <p className="text-sm text-body">
        {a(revoke ? 'revokeBody' : 'reissueBody')} <span dir="ltr">{action.cert.serial}</span>
      </p>
      {revoke && <TextAreaField label={a('reason')} required value={reason} onChange={setReason} rows={3} maxLength={500} />}
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={revoke ? 'danger' : 'primary'} loading={busy}>
          {a(revoke ? 'revoke' : 'reissue')}
        </Button>
        <Button type="button" variant="secondary" onClick={onClose}>
          {a('cancel')}
        </Button>
      </div>
    </form>
  );
}
