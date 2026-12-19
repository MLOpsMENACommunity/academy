'use client';

import { CONSULTATION_MAX_OFFERINGS, CONSULTATION_OFFERING_DURATIONS, DEFAULT_TIMEZONE, minutesOf, type AvailabilityWindow, type ConsultantSettingsBody, type ConsultantSettingsDto, type ConsultationOfferingDto, type ConsultationOfferingDuration } from '@academy/shared';
import { useState } from 'react';
import { CheckboxField, SelectField, TextAreaField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

/** Zones the academy's experts are likely in; any other saved zone is kept as an extra option. */
const ZONES = [
  'Africa/Cairo',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Qatar',
  'Asia/Kuwait',
  'Asia/Amman',
  'Asia/Beirut',
  'Asia/Baghdad',
  'Africa/Casablanca',
  'Africa/Tunis',
  'Africa/Algiers',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];
/** Saturday first, as the week runs in most of the region. */
const WEEK = [6, 0, 1, 2, 3, 4, 5];
const TIMES = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

export const EMPTY_SETTINGS: ConsultantSettingsDto = {
  enabled: false,
  price30Egp: null,
  price60Egp: null,
  meetingUrl: '',
  timezone: DEFAULT_TIMEZONE,
  minNoticeHours: 24,
  horizonDays: 30,
  availability: [],
  offerings: [],
  helpsWithEn: '',
  helpsWithAr: '',
  experienceEn: '',
  experienceAr: '',
  educationEn: '',
  educationAr: '',
  listOrder: null,
};

/** A new offering ('' id: created on save). */
const NEW_OFFERING: ConsultationOfferingDto = { id: '', nameEn: '', nameAr: '', descriptionEn: '', descriptionAr: '', mode: 'BOOK', durationMin: 60, price: 0, currency: 'EGP' };

const priceText = (n: number | null) => (n === null ? '' : String(n));
const priceValue = (s: string): number | null => (s.trim() === '' ? null : Number(s));

/**
 * An expert's consultation settings: prices, meeting link, time zone, notice, how far ahead,
 * and weekly hours. The speaker portal sends them without `enabled`; Admin → Consultations with it.
 */
export function ConsultantSettingsForm({
  initial,
  withEnabled,
  onSave,
}: {
  initial: ConsultantSettingsDto;
  withEnabled: boolean;
  onSave: (body: ConsultantSettingsBody) => Promise<ConsultantSettingsDto>;
}) {
  const { t } = useI18n();
  const [s, setS] = useState(initial);
  const [p30, setP30] = useState(priceText(initial.price30Egp));
  const [p60, setP60] = useState(priceText(initial.price60Egp));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof ConsultantSettingsDto>(k: K, v: ConsultantSettingsDto[K]) => {
    setS((prev) => ({ ...prev, [k]: v }));
    setSaved(false);
  };

  const windows = (day: number) => s.availability.map((w, i) => ({ w, i })).filter(({ w }) => w.weekday === day);
  const setWindow = (i: number, patch: Partial<AvailabilityWindow>) =>
    set(
      'availability',
      s.availability.map((w, j) => (j === i ? { ...w, ...patch } : w)),
    );
  const addWindow = (weekday: number) => {
    const last = windows(weekday).at(-1)?.w;
    const start = last ? last.end : '18:00';
    const end = TIMES[Math.min(TIMES.indexOf(start) + 4, TIMES.length - 1)]!;
    if (minutesOf(start) >= minutesOf(end)) return;
    set('availability', [...s.availability, { weekday, start, end }]);
  };

  async function save() {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const { enabled, listOrder, ...rest } = s;
    const offerings = rest.offerings.map(({ id, ...o }) => (id ? { id, ...o } : o));
    const body = { ...rest, offerings, price30Egp: priceValue(p30), price60Egp: priceValue(p60), ...(withEnabled ? { enabled, listOrder } : {}) };
    try {
      const next = await onSave(body);
      setS(next);
      setP30(priceText(next.price30Egp));
      setP60(priceText(next.price60Egp));
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, t));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors());
    } finally {
      setBusy(false);
    }
  }

  const zones = ZONES.includes(s.timezone) ? ZONES : [s.timezone, ...ZONES];
  const setOffering = (i: number, patch: Partial<ConsultationOfferingDto>) =>
    set(
      'offerings',
      s.offerings.map((o, j) => {
        if (j !== i) return o;
        const next = { ...o, ...patch };
        // Calls paid on the site are in EGP; only a request can be priced in USD.
        return next.mode === 'BOOK' ? { ...next, currency: 'EGP' } : next;
      }),
    );
  const offeringError = (i: number, field: string) => fieldErrors[`offerings.${i}.${field}`];

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {withEnabled && (
        <>
          <CheckboxField label={t('consultations.settings.enabled')} hint={t('consultations.settings.enabledHint')} checked={s.enabled} onChange={(v) => set('enabled', v)} />
          <TextField
            label={t('consultations.settings.listOrder')}
            hint={t('consultations.settings.listOrderHint')}
            inputMode="numeric"
            value={s.listOrder === null ? '' : String(s.listOrder)}
            onChange={(v) => {
              const digits = v.replace(/\D/g, '').slice(0, 3);
              set('listOrder', digits ? Number(digits) : null);
            }}
            error={fieldErrors.listOrder}
          />
        </>
      )}
      {(['experience', 'education', 'helpsWith'] as const).map((f) => (
        <div key={f} className="grid gap-4 sm:grid-cols-2">
          {(['En', 'Ar'] as const).map((lang) => (
            <TextAreaField
              key={lang}
              label={t(`consultations.settings.${f}${lang}`)}
              hint={t(`consultations.settings.${f}Hint`)}
              dir={lang === 'Ar' ? 'rtl' : undefined}
              value={s[`${f}${lang}`]}
              onChange={(v) => set(`${f}${lang}`, v)}
              error={fieldErrors[`${f}${lang}`]}
              maxLength={1000}
              rows={4}
            />
          ))}
        </div>
      ))}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('consultations.settings.price30')}
          hint={t('consultations.settings.priceHint')}
          inputMode="numeric"
          value={p30}
          onChange={(v) => {
            setP30(v.replace(/\D/g, ''));
            setSaved(false);
          }}
          error={fieldErrors.price30Egp}
        />
        <TextField
          label={t('consultations.settings.price60')}
          hint={t('consultations.settings.priceHint')}
          inputMode="numeric"
          value={p60}
          onChange={(v) => {
            setP60(v.replace(/\D/g, ''));
            setSaved(false);
          }}
          error={fieldErrors.price60Egp}
        />
      </div>
      <TextField
        label={t('consultations.settings.link')}
        hint={t('consultations.settings.linkHint')}
        type="url"
        value={s.meetingUrl}
        onChange={(v) => set('meetingUrl', v.trim())}
        error={fieldErrors.meetingUrl}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium text-fg">{t('consultations.settings.offerings')}</legend>
        <p className="text-[0.875rem] text-muted">{t('consultations.settings.offeringsHint')}</p>
        {s.offerings.map((o, i) => (
          <div key={o.id || `new-${i}`} className="flex flex-col gap-3 rounded-xl border border-line p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label={t('consultations.settings.offeringNameEn')} required value={o.nameEn} onChange={(v) => setOffering(i, { nameEn: v })} maxLength={80} error={offeringError(i, 'nameEn')} />
              <TextField label={t('consultations.settings.offeringNameAr')} required dir="rtl" value={o.nameAr} onChange={(v) => setOffering(i, { nameAr: v })} maxLength={80} error={offeringError(i, 'nameAr')} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextAreaField label={t('consultations.settings.offeringDescriptionEn')} value={o.descriptionEn} onChange={(v) => setOffering(i, { descriptionEn: v })} maxLength={1000} rows={3} />
              <TextAreaField label={t('consultations.settings.offeringDescriptionAr')} dir="rtl" value={o.descriptionAr} onChange={(v) => setOffering(i, { descriptionAr: v })} maxLength={1000} rows={3} />
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <SelectField
                label={t('consultations.settings.offeringMode')}
                value={o.mode}
                onChange={(v) => v && setOffering(i, { mode: v as ConsultationOfferingDto['mode'] })}
                options={[
                  { value: 'BOOK', label: t('consultations.settings.modeBOOK') },
                  { value: 'REQUEST', label: t('consultations.settings.modeREQUEST') },
                ]}
              />
              <SelectField
                label={t('consultations.settings.offeringLength')}
                value={String(o.durationMin)}
                onChange={(v) => v && setOffering(i, { durationMin: Number(v) as ConsultationOfferingDuration })}
                options={CONSULTATION_OFFERING_DURATIONS.map((m) => ({ value: String(m), label: t('consultations.minutes', { min: m }) }))}
              />
              <TextField
                label={t('consultations.settings.offeringPrice')}
                required
                inputMode="numeric"
                value={o.price ? String(o.price) : ''}
                onChange={(v) => setOffering(i, { price: Number(v.replace(/\D/g, '') || 0) })}
                error={offeringError(i, 'price')}
              />
              <SelectField
                label={t('consultations.settings.offeringCurrency')}
                value={o.currency}
                onChange={(v) => v && setOffering(i, { currency: v as ConsultationOfferingDto['currency'] })}
                options={(o.mode === 'BOOK' ? ['EGP'] : ['EGP', 'USD']).map((c) => ({ value: c, label: c }))}
                error={offeringError(i, 'currency')}
              />
            </div>
            <p className="text-[0.8125rem] text-muted">{t(`consultations.settings.modeHint${o.mode}`)}</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() =>
                set(
                  'offerings',
                  s.offerings.filter((_, j) => j !== i),
                )
              }
            >
              {t('consultations.settings.removeOffering')}
            </Button>
          </div>
        ))}
        {s.offerings.length < CONSULTATION_MAX_OFFERINGS && (
          <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => set('offerings', [...s.offerings, NEW_OFFERING])}>
            {t('consultations.settings.addOffering')}
          </Button>
        )}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label={t('consultations.settings.timezone')} value={s.timezone} onChange={(v) => v && set('timezone', v)} options={zones.map((z) => ({ value: z, label: z.replace('_', ' ') }))} />
        <TextField
          label={t('consultations.settings.notice')}
          hint={t('consultations.settings.noticeHint')}
          inputMode="numeric"
          value={String(s.minNoticeHours)}
          onChange={(v) => set('minNoticeHours', Number(v.replace(/\D/g, '') || 0))}
          error={fieldErrors.minNoticeHours}
        />
        <TextField
          label={t('consultations.settings.horizon')}
          inputMode="numeric"
          value={String(s.horizonDays)}
          onChange={(v) => set('horizonDays', Number(v.replace(/\D/g, '') || 0))}
          error={fieldErrors.horizonDays}
        />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium text-fg">{t('consultations.settings.hours')}</legend>
        <p className="text-[0.875rem] text-muted">{t('consultations.settings.hoursHint', { tz: s.timezone })}</p>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {WEEK.map((day) => (
            <li key={day} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start">
              <span className="w-28 shrink-0 pt-2.5 text-[0.9375rem] font-medium text-fg">{t(`consultations.settings.day${day}`)}</span>
              <div className="flex flex-1 flex-col gap-2">
                {windows(day).length === 0 && <span className="pt-2.5 text-[0.9375rem] text-muted">{t('consultations.settings.off')}</span>}
                {windows(day).map(({ w, i }) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={t('consultations.settings.from')}
                      value={w.start}
                      onChange={(e) => setWindow(i, { start: e.target.value })}
                      className="min-h-11 rounded-lg border border-line-strong bg-card px-2 text-[0.9375rem] tabular-nums"
                    >
                      {TIMES.slice(0, -1).map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <span aria-hidden>–</span>
                    <select
                      aria-label={t('consultations.settings.to')}
                      value={w.end}
                      onChange={(e) => setWindow(i, { end: e.target.value })}
                      className="min-h-11 rounded-lg border border-line-strong bg-card px-2 text-[0.9375rem] tabular-nums"
                    >
                      {TIMES.slice(1).map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        set(
                          'availability',
                          s.availability.filter((_, j) => j !== i),
                        )
                      }
                    >
                      {t('consultations.settings.remove')}
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => addWindow(day)}>
                  {t('consultations.settings.addHours')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {fieldErrors.availability && <p className="text-[0.875rem] text-danger">{fieldErrors.availability}</p>}
      </fieldset>

      {error && <Alert tone="danger">{error}</Alert>}
      {saved && <Alert tone="success">{t('consultations.settings.saved')}</Alert>}
      <Button type="submit" loading={busy} className="self-start">
        {t('consultations.settings.save')}
      </Button>
    </form>
  );
}
