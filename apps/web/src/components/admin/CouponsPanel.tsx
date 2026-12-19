'use client';

import { consultationCouponInputSchema, couponInputSchema, expertCouponInputSchema, siteCouponInputSchema, type AdminCouponDto, type AdminConsultantRowDto, type ConsultationCouponDto, type CouponState } from '@academy/shared';
import { useCallback, useEffect, useState } from 'react';
import { CheckboxField, SelectField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatMoney } from '@/lib/format';
import { issuesToErrors } from '@/lib/zod-errors';
import { fromLocalInput, toLocalInput } from './CourseForm';

interface Draft {
  code: string;
  discountType: 'PERCENT' | 'AMOUNT';
  value: string;
  maxUses: string;
  startsAt: string;
  endsAt: string;
  active: boolean;
  note: string;
  /** Consultation codes: one expert (instructor id), or '' for every expert. */
  instructorId: string;
}

const EMPTY: Draft = { code: '', discountType: 'PERCENT', value: '', maxUses: '', startsAt: '', endsAt: '', active: true, note: '', instructorId: '' };

const STATE_TONE: Record<CouponState, Tone> = { ACTIVE: 'success', SCHEDULED: 'info', EXPIRED: 'neutral', USED_UP: 'warning', OFF: 'neutral' };

function toDraft(c: AdminCouponDto | ConsultationCouponDto): Draft {
  return {
    code: c.code,
    discountType: c.discountType,
    value: String(c.value),
    maxUses: c.maxUses === null ? '' : String(c.maxUses),
    startsAt: toLocalInput(c.startsAt),
    endsAt: toLocalInput(c.endsAt),
    active: c.active,
    note: c.note ?? '',
    instructorId: 'instructorId' in c ? (c.instructorId ?? '') : '',
  };
}

/**
 * Admin → Courses → {course} → Coupons: discount codes students type at the payment step.
 * Without a course (Admin → Payments → Site-wide codes): codes for every paid course, percentage only.
 * `consultations` (Admin → Consultations → Promo codes): codes for one expert or for every expert, in EGP.
 * `expert` (the expert's own page, /consultations/expert): their codes, for their calls only, in EGP.
 */
export function CouponsPanel({
  courseId,
  paid = true,
  price = 0,
  currency: courseCurrency = '',
  consultations: adminConsultations = false,
  expert = false,
}: {
  courseId?: string;
  paid?: boolean;
  price?: number;
  currency?: string;
  consultations?: boolean;
  expert?: boolean;
}) {
  // An expert's codes are consultation codes without the "for which expert" choice.
  const consultations = adminConsultations || expert;
  const { locale, t } = useI18n();
  const c = (k: string, v?: Record<string, string | number>) => t(`admin.coupons.${k}`, v);
  const [list, setList] = useState<(AdminCouponDto | ConsultationCouponDto)[] | null>(null);
  const [experts, setExperts] = useState<AdminConsultantRowDto[]>([]);
  const currency = consultations ? 'EGP' : courseCurrency;
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const site = !courseId && !consultations;
  const base = expert ? '/consultations/expert/coupons' : consultations ? '/admin/consultations/coupons' : site ? '/admin/coupons' : `/admin/courses/${courseId}/coupons`;
  useEffect(() => {
    if (!adminConsultations) return;
    // The experts list needs SPEAKERS; without it only "every expert" can be picked.
    api<AdminConsultantRowDto[]>('/admin/consultations/experts')
      .then((rows) => setExperts(rows.filter((r) => r.settings)))
      .catch(() => setExperts([]));
  }, [adminConsultations]);
  const load = useCallback(() => {
    api<AdminCouponDto[]>(base)
      .then(setList)
      .catch((err) => setError(errorMessage(err, t)));
  }, [base, t]);
  useEffect(load, [load]);

  const set = <K extends keyof Draft>(k: K) => (v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  async function save() {
    if (!draft) return;
    setError(null);
    const { instructorId, ...fields } = draft;
    const values = { ...fields, startsAt: fromLocalInput(draft.startsAt), endsAt: fromLocalInput(draft.endsAt) };
    const parsed = expert
      ? expertCouponInputSchema.safeParse(values)
      : consultations
      ? consultationCouponInputSchema.safeParse({ ...values, instructorId: instructorId || null })
      : (site ? siteCouponInputSchema : couponInputSchema).safeParse(values);
    if (!parsed.success) {
      setErrors(issuesToErrors(parsed.error.issues, t));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api(editing ? `${base}/${editing}` : base, { method: editing ? 'PUT' : 'POST', json: parsed.data });
      setDraft(null);
      setEditing(null);
      load();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function remove(coupon: AdminCouponDto) {
    if (!window.confirm(c('confirmDelete', { code: coupon.code }))) return;
    setError(null);
    try {
      await api(`${base}/${coupon.id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  const discountText = (x: { discountType: string; value: number }) =>
    x.discountType === 'PERCENT' ? `${x.value}%` : formatMoney(x.value, currency, locale);
  const preview = draft && Number(draft.value) > 0 && price > 0
    ? Math.max(price - (draft.discountType === 'PERCENT' ? Math.floor((price * Number(draft.value)) / 100) : Number(draft.value)), 1)
    : null;

  if (!paid) return <Alert tone="info">{c('freeCourse')}</Alert>;

  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-sm text-muted">{expert ? t('consultations.portal.coupons.intro') : consultations ? c('consultations.intro') : site ? c('site.intro') : c('intro')}</p>
      {error && <Alert tone="danger">{error}</Alert>}

      {draft ? (
        <Card className="space-y-4 p-5">
          <h3 className="text-base font-semibold">{editing ? c('editTitle') : c('newTitle')}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={c('code')} hint={c('codeHint')} value={draft.code} onChange={set('code')} error={errors.code} required autoCapitalize="characters" dir="ltr" />
            {adminConsultations && (
              <SelectField
                label={c('consultations.for')}
                value={draft.instructorId}
                onChange={(v) => set('instructorId')(v ?? '')}
                placeholder={c('consultations.everyExpert')}
                hideOptional
                options={[
                  ...experts.map((x) => ({ value: x.instructorId, label: x.name })),
                  ...(draft.instructorId && !experts.some((x) => x.instructorId === draft.instructorId)
                    ? [{ value: draft.instructorId, label: (list?.find((x) => 'instructorId' in x && x.instructorId === draft.instructorId) as ConsultationCouponDto | undefined)?.expertName ?? draft.instructorId }]
                    : []),
                ]}
              />
            )}
            {!site && (
            <SelectField
              label={c('type')}
              value={draft.discountType}
              onChange={(v) => set('discountType')((v ?? 'PERCENT') as Draft['discountType'])}
              options={[
                { value: 'PERCENT', label: c('percent') },
                { value: 'AMOUNT', label: c('amount', { currency }) },
              ]}
              required
            />
            )}
            <TextField
              label={draft.discountType === 'PERCENT' ? c('valuePercent') : c('valueAmount', { currency })}
              hint={preview !== null ? c('preview', { amount: formatMoney(preview, currency, locale), price: formatMoney(price, currency, locale) }) : undefined}
              value={draft.value}
              onChange={set('value')}
              error={errors.value}
              inputMode="numeric"
              required
            />
            <TextField label={c('maxUses')} hint={c('maxUsesHint')} value={draft.maxUses} onChange={set('maxUses')} error={errors.maxUses} inputMode="numeric" />
            <TextField label={c('startsAt')} hint={c('dateHint')} type="datetime-local" value={draft.startsAt} onChange={set('startsAt')} error={errors.startsAt} />
            <TextField label={c('endsAt')} hint={c('dateHint')} type="datetime-local" value={draft.endsAt} onChange={set('endsAt')} error={errors.endsAt} />
            <TextField label={c('note')} hint={c('noteHint')} value={draft.note} onChange={set('note')} error={errors.note} className="sm:col-span-2" />
          </div>
          <CheckboxField label={c('active')} hint={c('activeHint')} checked={draft.active} onChange={set('active')} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={save} loading={busy}>
              {editing ? c('save') : c('create')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setEditing(null);
                setErrors({});
              }}
            >
              {t('common.cancel')}
            </Button>
          </div>
        </Card>
      ) : (
        <Button type="button" onClick={() => setDraft(EMPTY)}>
          {c('add')}
        </Button>
      )}

      {list === null ? null : list.length === 0 ? (
        <p className="rounded-card border border-dashed border-line-strong/50 p-8 text-center text-muted">{c('empty')}</p>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full text-sm">
            <thead className="bg-muted-bg text-start text-muted">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{c('code')}</th>
                <th className="px-3 py-2 text-start font-medium">{c('discount')}</th>
                <th className="px-3 py-2 text-start font-medium">{c('uses')}</th>
                <th className="px-3 py-2 text-start font-medium">{c('window')}</th>
                <th className="px-3 py-2 text-start font-medium">{c('status')}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id} className="border-t border-line align-top">
                  <td className="px-3 py-2">
                    <span className="font-mono font-semibold" dir="ltr">{x.code}</span>
                    {adminConsultations && 'instructorId' in x && (
                      <p className="text-xs text-body">
                        {x.expertName ?? c('consultations.everyExpert')}
                        {x.createdByExpert && ` · ${c('consultations.byExpert')}`}
                      </p>
                    )}
                    {x.note && <p className="text-xs text-muted">{x.note}</p>}
                  </td>
                  <td className="px-3 py-2">{discountText(x)}</td>
                  <td className="px-3 py-2">
                    {x.maxUses === null ? c('usedUnlimited', { used: x.used }) : c('usedOf', { used: x.used, max: x.maxUses })}
                    <p className="text-xs text-muted">{consultations ? c('consultations.paid', { count: x.enrolled }) : c('enrolled', { count: x.enrolled })}</p>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {x.startsAt ? formatDateTime(x.startsAt, locale) : c('now')} → {x.endsAt ? formatDateTime(x.endsAt, locale) : c('noEnd')}
                  </td>
                  <td className="px-3 py-2">
                    <Badge tone={STATE_TONE[x.state]}>{c(`state.${x.state}`)}</Badge>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setDraft(toDraft(x));
                        setEditing(x.id);
                        setErrors({});
                      }}
                    >
                      {c('edit')}
                    </Button>
                    {x.used === 0 && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => remove(x)}>
                        {c('delete')}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
