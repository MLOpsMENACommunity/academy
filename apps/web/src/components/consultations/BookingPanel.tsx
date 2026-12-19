'use client';

import {
  CONSULTATION_WALLET_LABELS,
  type ConsultantDetailDto,
  type ConsultationOfferingDto,
  type ConsultationPaymentDto,
  type ConsultationQuoteDto,
  type ConsultationWallet,
  type MyConsultationDto,
} from '@academy/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { TextAreaField, TextField } from '@/components/forms/fields';
import { InstapayLink } from '@/components/payments/InstapayLink';
import { Alert } from '@/components/ui/Alert';
import { Button, buttonClass } from '@/components/ui/Button';
import { IconCheck, IconClock } from '@/components/ui/Icons';
import { useI18n } from '@/i18n/client';
import type { Translate } from '@/i18n/translator';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { viewerTimezone } from '@/lib/format';
import { pick } from '@/lib/sessions';
import { egp, offeringPrice, whenLabel } from './shared';
import { SlotPicker } from './SlotPicker';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ['image/jpeg', 'image/png', 'application/pdf'];

/** What a student can pick: a plain call length, or one of the expert's named offerings. */
type Choice = { key: string; label: string; description: string; durationMin: number; priceEgp: number | null; offering: ConsultationOfferingDto | null };

/**
 * The booking journey, one step at a time: choose a session (no prices yet), pick a day and time,
 * then see the price, add a promo code and pay by a wallet with the transfer screenshot. The
 * picked time is held while the academy checks the payment and booked when it is approved. A
 * "request" session (e.g. a company consultation) shows its price and takes a request instead.
 * After signing in, the session and time come back from the address (?session=…&time=…).
 */
export function BookingPanel({ expert }: { expert: ConsultantDetailDto }) {
  const { locale, t } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const path = usePathname() ?? `/${locale}/consultations/${expert.slug}`;
  const choices: Choice[] = [
    ...expert.offerings.map((o) => ({
      key: `off-${o.id}`,
      label: pick(locale, o.nameEn, o.nameAr),
      description: pick(locale, o.descriptionEn, o.descriptionAr),
      durationMin: o.durationMin,
      priceEgp: o.mode === 'BOOK' ? o.price : null,
      offering: o,
    })),
    ...([30, 60] as const)
      .filter((m) => (m === 30 ? expert.price30Egp : expert.price60Egp) !== null)
      .map((m) => ({ key: `len-${m}`, label: t('consultations.expert.plainCall', { min: m }), description: '', durationMin: m, priceEgp: m === 30 ? expert.price30Egp : expert.price60Egp, offering: null })),
  ];
  const [choiceKey, setChoiceKey] = useState<string | null>(choices.length === 1 ? choices[0]!.key : null);
  const [initialSlot, setInitialSlot] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const choice = choices.find((c) => c.key === choiceKey) ?? null;
  const duration = choice?.durationMin ?? 60;
  const isRequest = choice?.offering?.mode === 'REQUEST';
  const [payment, setPayment] = useState<ConsultationPaymentDto | null>(null);
  const [method, setMethod] = useState<ConsultationWallet | null>(null);
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [code, setCode] = useState('');
  const [quote, setQuote] = useState<ConsultationQuoteDto | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tz, setTz] = useState('UTC');
  const price = choice?.priceEgp ?? null;
  // Where the visitor is in the journey (the bar under the panel's title): 1 session, 2 time, 3 price and pay.
  const step = !choice ? 1 : isRequest ? 3 : slot ? 3 : 2;
  const stepRef = useRef<HTMLDivElement>(null);
  const lastStep = useRef(step);

  // On phones, a step that opens below the fold scrolls into view, so the journey keeps moving.
  useEffect(() => {
    if (step <= lastStep.current) {
      lastStep.current = step;
      return;
    }
    lastStep.current = step;
    // On wide screens the panel is sticky beside the profile: scrolling the page would only move the profile.
    if (window.matchMedia('(min-width: 64rem)').matches) return;
    const el = stepRef.current?.querySelector<HTMLElement>(`[data-step="${step}"]`);
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { top, bottom } = el.getBoundingClientRect();
    if (top > window.innerHeight * 0.7 || bottom < 0) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }, [step]);

  // Back from signing in: the session and time picked before.
  useEffect(() => {
    setTz(viewerTimezone());
    const q = new URLSearchParams(window.location.search);
    const session = q.get('session');
    if (session && choices.some((c) => c.key === session)) setChoiceKey(session);
    const time = q.get('time');
    if (time && !Number.isNaN(Date.parse(time))) setInitialSlot(time);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    api<ConsultationPaymentDto>('/consultations/payment')
      .then((p) => {
        setPayment(p);
        setMethod(p.methods[0]?.kind ?? null);
      })
      .catch(() => setPayment({ methods: [], supportWhatsapp: '' }));
  }, [user]);

  function choose(key: string) {
    setChoiceKey(key);
    setSlot(null);
    setInitialSlot(null);
    setQuote(null);
    setCouponError(null);
    setError(null);
  }

  const callBody = () => (choice?.offering ? { offeringId: choice.offering.id } : { durationMin: duration });

  async function applyCode() {
    if (!code.trim()) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      setQuote(await api<ConsultationQuoteDto>(`/consultations/experts/${expert.slug}/quote`, { method: 'POST', json: { code, ...callBody() } }));
    } catch (err) {
      setQuote(null);
      setCouponError(couponMessage(err, t));
    } finally {
      setCouponBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!method || !slot) return;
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
    body.append('startsAt', slot);
    if (quote) body.append('couponCode', quote.code);
    body.append('screenshot', file!);
    setBusy(true);
    setError(null);
    try {
      const b = await api<MyConsultationDto>(`/consultations/experts/${expert.slug}/purchases`, { method: 'POST', body });
      router.push(`/${locale}/consultations/bookings/${b.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SLOT_TAKEN') {
        setSlot(null);
        setReloadKey((n) => n + 1);
      }
      if (err instanceof ApiError && err.code?.startsWith('COUPON_')) {
        setQuote(null);
        setCouponError(couponMessage(err, t));
      }
      setError(errorMessage(err, t));
      setBusy(false);
    }
  }

  const returnTo = `${path}?${new URLSearchParams({ ...(choice ? { session: choice.key } : {}), ...(slot ? { time: slot } : {}) }).toString()}`;
  const total = quote ? quote.totalEgp : price;

  return (
    <div id="book" className="flex h-fit min-w-0 scroll-mt-6 flex-col gap-6 overflow-hidden rounded-2xl border border-line bg-card shadow-md lg:sticky lg:top-6">
      <div className="bg-linear-to-br from-primary to-primary-hover px-5 py-4 text-white sm:px-6">
        <h2 className="text-[1.25rem] text-white">{t('consultations.expert.bookTitle')}</h2>
        <p className="mt-0.5 text-[0.875rem] text-white/85">{t('consultations.expert.bookSub')}</p>
        <div
          role="progressbar"
          aria-label={t('consultations.expert.progress')}
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={step}
          aria-valuetext={t('consultations.expert.progressText', { step, total: 3 })}
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/25"
        >
          <div className="cons-progress h-full origin-left rounded-full bg-cta rtl:origin-right" style={{ transform: `scaleX(${step / 3})` }} />
        </div>
      </div>
      <div ref={stepRef} className="flex min-w-0 flex-col gap-6 px-5 pb-5 sm:px-6 sm:pb-6">

      {/* 1. The session */}
      <section data-step="1" aria-labelledby="step-session" className="flex flex-col gap-3">
        <StepTitle id="step-session" n={1} done={Boolean(choice)} title={t('consultations.expert.stepSession')} />
        <div className="flex flex-col gap-2">
          {choices.map((c) => {
            const on = choice?.key === c.key;
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={on}
                onClick={() => choose(c.key)}
                className={`flex gap-3 rounded-xl border p-4 text-start transition-colors ${on ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-line hover:border-primary hover:bg-muted-bg'}`}
              >
                <span aria-hidden className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-primary' : 'border-line-strong'}`}>
                  {on && <span className="size-2.5 rounded-full bg-primary" />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className={`font-semibold ${on ? 'text-primary' : 'text-fg'}`}>{c.label}</span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted">
                    <span className="inline-flex items-center gap-1">
                      <IconClock size={14} />
                      {t('consultations.minutes', { min: c.durationMin })}
                    </span>
                    {c.offering?.mode === 'REQUEST' && <span className="rounded-full bg-logo-amber-soft px-2 py-0.5 text-accent">{t('consultations.filterCompanies')}</span>}
                  </span>
                  {c.description && <span className={`text-[0.875rem] leading-relaxed text-body ${on ? '' : 'line-clamp-2'}`}>{c.description}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {choice && isRequest && choice.offering && (
        <section data-step="3" aria-labelledby="step-request" className="cons-step-in flex min-w-0 scroll-mt-4 flex-col gap-3 border-t border-line pt-5">
          <StepTitle id="step-request" n={2} done={false} title={t('consultations.expert.stepPrice')} />
          <p className="text-[0.9375rem] text-body">{t('consultations.expert.price', { price: offeringPrice(choice.offering, locale), min: duration })}</p>
          <RequestForm key={choice.offering.id} expert={expert} offering={choice.offering} signedIn={Boolean(user)} authLoading={authLoading} here={returnTo} />
        </section>
      )}

      {/* 2. The day and time */}
      {choice && !isRequest && (
        <section data-step="2" key={choice.key} aria-labelledby="step-time" className="cons-step-in flex min-w-0 scroll-mt-4 flex-col gap-3 border-t border-line pt-5">
          <StepTitle id="step-time" n={2} done={Boolean(slot)} title={t('consultations.expert.stepTime')} />
          <SlotPicker
            url={`/consultations/experts/${expert.slug}/slots?duration=${duration}`}
            horizonDays={expert.horizonDays}
            value={slot}
            onChange={setSlot}
            initialValue={initialSlot}
            reloadKey={reloadKey}
          />
        </section>
      )}

      {/* 3. The price and paying */}
      {choice && !isRequest && slot && price !== null && (
        <section data-step="3" aria-labelledby="step-pay" className="cons-step-in flex min-w-0 scroll-mt-4 flex-col gap-4 border-t border-line pt-5">
          <StepTitle id="step-pay" n={3} done={false} title={t('consultations.expert.stepPrice')} />
          <dl className="flex flex-col gap-2 rounded-xl bg-muted-bg p-4 text-[0.9375rem]">
            <div className="flex justify-between gap-3">
              <dt className="text-body">{choice.label}</dt>
              <dd className="font-medium text-fg tabular-nums">{egp(price, locale)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-[0.875rem] text-muted">
              <dt>{t('consultations.expert.when')}</dt>
              <dd>{whenLabel(slot, locale, tz)}</dd>
            </div>
            {quote && (
              <div className="flex justify-between gap-3 text-success">
                <dt>{t('consultations.expert.discount', { code: quote.code })}</dt>
                <dd className="tabular-nums">−{egp(quote.discountEgp, locale)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-line pt-2 text-[1.0625rem] font-semibold text-fg">
              <dt>{t('consultations.expert.total')}</dt>
              <dd className="tabular-nums">{egp(total ?? price, locale)}</dd>
            </div>
          </dl>

          {authLoading ? null : !user ? (
            <Link href={`/${locale}/login?returnTo=${encodeURIComponent(returnTo)}`} className={buttonClass('accent', 'lg', 'w-full')}>
              {t('consultations.expert.signIn')}
            </Link>
          ) : !payment ? null : payment.methods.length === 0 ? (
            <Alert tone="info">{t('consultations.expert.paymentsClosed')}</Alert>
          ) : (
            <>
              <div>
                <label htmlFor="consultation-code" className="mb-1.5 block text-sm font-semibold text-fg">
                  {t('consultations.expert.coupon')}
                </label>
                {quote ? (
                  <p className="flex flex-wrap items-center gap-2 text-[0.9375rem] text-success">
                    <span>{t('consultations.expert.couponApplied', { code: quote.code })}</span>
                    <button
                      type="button"
                      className="font-medium text-primary underline"
                      onClick={() => {
                        setQuote(null);
                        setCode('');
                      }}
                    >
                      {t('consultations.expert.couponRemove')}
                    </button>
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      id="consultation-code"
                      dir="ltr"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void applyCode();
                        }
                      }}
                      maxLength={32}
                      autoCapitalize="characters"
                      aria-invalid={couponError ? true : undefined}
                      aria-describedby={couponError ? 'consultation-code-error' : undefined}
                      className="min-h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-card px-3 uppercase"
                    />
                    <Button type="button" variant="secondary" loading={couponBusy} onClick={() => void applyCode()}>
                      {t('consultations.expert.couponApply')}
                    </Button>
                  </div>
                )}
                {couponError && (
                  <p id="consultation-code-error" className="mt-1 text-sm text-danger">
                    {couponError}
                  </p>
                )}
              </div>

              <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
                <h3 className="font-medium text-fg">{t('consultations.expert.payTitle', { price: egp(total ?? price, locale) })}</h3>
                <fieldset>
                  <legend className="text-[0.9375rem] text-body">{t('consultations.expert.payHow')}</legend>
                  <ul className="mt-2 flex flex-col gap-2">
                    {payment.methods.map((m) => (
                      <li key={m.kind}>
                        <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${method === m.kind ? 'border-primary bg-primary-soft' : 'border-line'}`}>
                          <input type="radio" name="method" className="mt-1" checked={method === m.kind} onChange={() => setMethod(m.kind)} />
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium text-fg">{CONSULTATION_WALLET_LABELS[m.kind][locale]}</span>
                            {/* A payment link in the address field is the button below, not a long line of text. */}
                            {m.handle !== m.link && (
                              <span dir="ltr" className="block break-all text-body tabular-nums select-all">
                                {m.handle}
                              </span>
                            )}
                            {m.name && <span className="block break-words text-[0.8125rem] text-muted">{t('consultations.booking.payName', { name: m.name })}</span>}
                          </span>
                        </label>
                        <InstapayLink link={m.link} qr={method === m.kind ? m.qr : null} className="mt-2 ps-3" />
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
            </>
          )}
        </section>
      )}
      </div>
    </div>
  );
}

function StepTitle({ id, n, done, title }: { id: string; n: number; done: boolean; title: string }) {
  return (
    <h3 id={id} className="flex items-center gap-3 font-semibold text-fg">
      <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-sm transition-colors ${done ? 'bg-primary text-white' : 'bg-primary-soft text-primary'}`}>
        {done ? (
          <span key="done" className="badge-pop">
            <IconCheck size={15} strokeWidth={2.6} />
          </span>
        ) : (
          n
        )}
      </span>
      {title}
    </h3>
  );
}

/** A promo code error in the reader's language. */
function couponMessage(err: unknown, t: Translate): string {
  if (err instanceof ApiError && err.code) {
    const key = `consultations.expert.couponErrors.${err.code}`;
    const msg = t(key);
    if (msg !== key) return msg;
  }
  return errorMessage(err, t);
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
    <form onSubmit={(e) => void submit(e)} className="flex min-w-0 flex-col gap-4 border-t border-line pt-5">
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
