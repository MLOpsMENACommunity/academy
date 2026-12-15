'use client';

import type { PromoBanner } from '@academy/shared';
import { CheckboxField, TextField } from '@/components/forms/fields';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { siteUrl } from '@/lib/site';
import { fromLocalInput, toLocalInput } from './CourseForm';

/** Admin → Settings → Promotion banner (the strip above the header on every page). */
export function PromoBannerEditor({
  value,
  errors,
  onChange,
}: {
  value: PromoBanner;
  errors: Record<string, string>;
  onChange: (next: PromoBanner) => void;
}) {
  const { t } = useI18n();
  const p = (k: string, v?: Record<string, string>) => t(`admin.promo.${k}`, v);
  const set = <K extends keyof PromoBanner>(k: K) => (v: PromoBanner[K]) => onChange({ ...value, [k]: v });
  const err = (k: string) => errors[`promoBanner.${k}`];
  const date = (k: 'startsAt' | 'endsAt') => (v: string) => set(k)(fromLocalInput(v));
  const code = value.code.trim().toUpperCase();
  return (
    <Card>
      <fieldset>
        <legend className="text-lg font-semibold text-fg">{p('title')}</legend>
        <p className="mt-1 max-w-2xl text-sm text-muted">{p('intro')}</p>
        <div className="mt-4">
          <CheckboxField label={p('enabled')} checked={value.enabled} onChange={set('enabled')} />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField label={p('textEn')} hint={p('textHint')} value={value.textEn} onChange={set('textEn')} error={err('textEn')} required={value.enabled} dir="ltr" />
          <TextField label={p('textAr')} hint={p('textHint')} value={value.textAr} onChange={set('textAr')} error={err('textAr')} required={value.enabled} dir="rtl" />
          <TextField label={p('code')} value={value.code} onChange={set('code')} error={err('code')} autoCapitalize="characters" dir="ltr" />
          <TextField label={p('href')} hint={p('hrefHint')} value={value.href} onChange={set('href')} error={err('href')} dir="ltr" />
          <TextField label={p('startsAt')} hint={p('dateHint')} type="datetime-local" value={toLocalInput(value.startsAt)} onChange={date('startsAt')} error={err('startsAt')} />
          <TextField label={p('endsAt')} hint={p('dateHint')} type="datetime-local" value={toLocalInput(value.endsAt)} onChange={date('endsAt')} error={err('endsAt')} />
        </div>
        {code && (
          <p className="mt-3 text-sm text-muted">
            {p('shareLink')}{' '}
            <span className="ltr-embed font-mono text-fg" dir="ltr">{`${siteUrl}/ar/courses?coupon=${code}`}</span>
          </p>
        )}
      </fieldset>
    </Card>
  );
}
