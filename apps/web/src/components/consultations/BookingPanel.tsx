'use client';

import { CONSULTATION_WALLET_LABELS, type ConsultantDetailDto, type ConsultationOfferingDto, type ConsultationPaymentDto, type ConsultationWallet, type MyConsultationDto } from '@academy/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { TextAreaField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { pick } from '@/lib/sessions';
import { egp, offeringPrice } from './shared';
import { SlotPicker } from './SlotPicker';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ['image/jpeg', 'image/png', 'application/pdf'];

/** What a student can pick: a plain call length, or one of the expert's named offerings. */
type Choice = { key: string; label: string; durationMin: 30 | 60; priceEgp: number | null; offering: ConsultationOfferingDto | null };

/**
 * Pay first, then book: the expert's open times (to see before paying), then paying for a call
 * length or a named offering: send the price by a wallet and upload the transfer screenshot. The
 * academy checks it, and the student books a time once it's approved. A "request" offering (e.g. a
 * company consultation) takes a request instead: the team follows up and invoices by hand.
 */
export function BookingPanel({ expert }: { expert: ConsultantDetailDto }) {
  const { locale, t } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const here = usePathname() ?? `/${locale}/consultations/${expert.slug}`;
  const choices: Choice[] = [
    ...([30, 60] as const)
      .filter((m) => (m === 30 ? expert.price30Egp : expert.price60Egp) !== null)
      .map((m) => ({ key: `len-${m}`, label: t('consultations.minutes', { min: m }), durationMin: m, priceEgp: m === 30 ? expert.price30Egp : expert.price60Egp, offering: null })),
    ...expert.offerings.map((o) => ({ key: `off-${o.id}`, label: pick(locale, o.nameEn, o.nameAr), durationMin: o.durationMin, priceEgp: o.mode === 'BOOK' ? o.price : null, offering: o })),
  ];
  const [choiceKey, setChoiceKey] = useState(choices[0]?.key ?? '');
  const choice = choices.find((c) => c.key === choiceKey) ?? choices[0];
  const duration = choice?.durationMin ?? 30;
  const isRequest = choice?.offering?.mode === 'REQUEST';
  const [payment, setPayment] = useState<ConsultationPaymentDto | null>(null);
  const [method, setMethod] = useState<ConsultationWallet | null>(null);
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const price = choice?.priceEgp ?? null;

  useEffect(() => {
    if (!user) return;
    api<ConsultationPaymentDto>('/consultations/payment')
      .then((p) => {
        setPayment(p);
        setMethod(p.methods[0]?.kind ?? null);
      })
      .catch(() => setPayment({ methods: [], supportWhatsapp: '' }));
  }, [user]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!method) return;
    const problem = !file ? 'FILE_REQUIRED' : file.size > MAX_BYTES ? 'FILE_TOO_LARGE' : file.type && !ACCEPT.includes(file.type) ? 'FILE_TYPE' : null;
    if (problem) {
      setError(t(`payment.errors.${problem}`));
      return;
    }
    const body = new FormData();
    if (choice?.offering) body.append('offeringId', choice.offering.id);
    else body.append('durationMin', String(duration));
    body.append('method', method);
    body.append('transactionRef', ref);
    body.append('note', note);
    body.append('screenshot', file!);
    setBusy(true);
    setError(null);
    try {
      const b = await api<MyConsultationDto>(`/consultations/experts/${expert.slug}/purchases`, { method: 'POST', body });
      router.push(`/${locale}/consultations/bookings/${b.id}`);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(false);
    }
  }

  const chip = (on: boolean) => `min-h-11 flex-1 rounded-xl border px-3 text-[0.9375rem] ${on ? 'border-primary bg-primary-soft font-medium text-primary' : 'border-line text-body hover:bg-muted-bg'}`;

  return (
    <Card className="flex h-fit flex-col gap-5 p-5 lg:sticky lg:top-6">
      <h2 className="text-[1.25rem]">{t('consultations.expert.bookTitle')}</h2>

      {choices.length > 1 && (
        <fieldset>
          <legend className="text-[0.9375rem] font-medium text-fg">{t(expert.offerings.length ? 'consultations.expert.kind' : 'consultations.expert.length')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {choices.map((c) => (
              <button key={c.key} type="button" aria-pressed={choice?.key === c.key} onClick={() => setChoiceKey(c.key)} className={chip(choice?.key === c.key)}>
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {choice?.offering && pick(locale, choice.offering.descriptionEn, choice.offering.descriptionAr) && (
        <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-body">{pick(locale, choice.offering.descriptionEn, choice.offering.descriptionAr)}</p>
      )}
      {isRequest && choice?.offering ? (
        <p className="text-[0.9375rem] text-body">{t('consultations.expert.price', { price: offeringPrice(choice.offering, locale), min: duration })}</p>
      ) : (
        price !== null && <p className="text-[0.9375rem] text-body">{t('consultations.expert.price', { price: egp(price, locale), min: duration })}</p>
      )}

      {isRequest && choice?.offering ? (
        <RequestForm key={choice.offering.id} expert={expert} offering={choice.offering} signedIn={Boolean(user)} authLoading={authLoading} here={here} />
      ) : (
        <>

      <section aria-labelledby="open-times" className="flex flex-col gap-3">
        <h3 id="open-times" className="font-medium text-fg">
          {t('consultations.expert.openTimes')}
        </h3>
        <p className="text-[0.8125rem] text-muted">{t('consultations.expert.openTimesHint')}</p>
        <SlotPicker url={`/consultations/experts/${expert.slug}/slots?duration=${duration}`} horizonDays={expert.horizonDays} />
      </section>

      {authLoading ? null : !user ? (
        <Link href={`/${locale}/login?returnTo=${encodeURIComponent(here)}`} className={buttonClass('accent', 'lg', 'w-full')}>
          {t('consultations.expert.signIn')}
        </Link>
      ) : !payment ? null : payment.methods.length === 0 ? (
        <Alert tone="info">{t('consultations.expert.paymentsClosed')}</Alert>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4 border-t border-line pt-5">
          <h3 className="font-medium text-fg">{t('consultations.expert.payTitle', { price: price !== null ? egp(price, locale) : '' })}</h3>
          <fieldset>
            <legend className="text-[0.9375rem] text-body">{t('consultations.expert.payHow')}</legend>
            <ul className="mt-2 flex flex-col gap-2">
              {payment.methods.map((m) => (
                <li key={m.kind}>
                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${method === m.kind ? 'border-primary bg-primary-soft' : 'border-line'}`}>
                    <input type="radio" name="method" className="mt-1" checked={method === m.kind} onChange={() => setMethod(m.kind)} />
                    <span>
                      <span className="block font-medium text-fg">{CONSULTATION_WALLET_LABELS[m.kind][locale]}</span>
                      <span dir="ltr" className="block text-body tabular-nums select-all">
                        {m.handle}
                      </span>
                      {m.name && <span className="block text-[0.8125rem] text-muted">{t('consultations.booking.payName', { name: m.name })}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <TextField label={t('consultations.expert.reference')} hint={t('consultations.expert.referenceHint')} dir="ltr" value={ref} onChange={setRef} maxLength={100} />
          <div>
            <label htmlFor="consultation-proof" className="mb-1.5 block text-sm font-semibold text-fg">
              {t('payment.screenshot')} <span className="text-danger" aria-hidden>*</span>
            </label>
            <input
              id="consultation-proof"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              aria-required="true"
              aria-describedby="consultation-proof-hint"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm file:me-3 file:min-h-11 file:rounded-full file:border-0 file:bg-ink file:px-5 file:font-medium file:text-white"
            />
            <p id="consultation-proof-hint" className="mt-1 text-xs text-muted">
              🔒 {t('payment.screenshotHint')}
            </p>
          </div>
          <TextAreaField label={t('consultations.expert.note')} hint={t('consultations.expert.noteHint')} value={note} onChange={setNote} maxLength={1000} rows={3} />
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" variant="accent" size="lg" loading={busy} disabled={!method}>
            {t('consultations.expert.submitPayment')}
          </Button>
          <p className="text-[0.8125rem] leading-relaxed text-muted">{t('consultations.expert.afterPay')}</p>
        </form>
      )}
        </>
      )}
    </Card>
  );
}

/** A request for an offering invoiced by hand: who they are and what they need. The team replies. */
function RequestForm({ expert, offering, signedIn, authLoading, here }: { expert: ConsultantDetailDto; offering: ConsultationOfferingDto; signedIn: boolean; authLoading: boolean; here: string }) {
  const { locale, t } = useI18n();
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/consultations/experts/${expert.slug}/requests`, { method: 'POST', json: { offeringId: offering.id, company, phone, message } });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) return null;
  if (!signedIn) {
    return (
      <Link href={`/${locale}/login?returnTo=${encodeURIComponent(here)}`} className={buttonClass('accent', 'lg', 'w-full')}>
        {t('consultations.request.signIn')}
      </Link>
    );
  }
  if (sent) return <Alert tone="success">{t('consultations.request.sent')}</Alert>;
  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4 border-t border-line pt-5">
      <h3 className="font-medium text-fg">{t('consultations.request.title')}</h3>
      <p className="text-[0.9375rem] text-body">{t('consultations.request.intro')}</p>
      <TextField label={t('consultations.request.company')} required value={company} onChange={setCompany} maxLength={120} />
      <TextField label={t('consultations.request.phone')} hint={t('consultations.request.phoneHint')} type="tel" dir="ltr" value={phone} onChange={setPhone} maxLength={40} />
      <TextAreaField label={t('consultations.request.message')} hint={t('consultations.request.messageHint')} required value={message} onChange={setMessage} maxLength={2000} rows={5} />
      {error && <Alert tone="danger">{error}</Alert>}
      <Button type="submit" variant="accent" size="lg" loading={busy}>
        {t('consultations.request.submit')}
      </Button>
    </form>
  );
}
