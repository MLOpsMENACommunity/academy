'use client';

import {
  isInstapayLink,
  asciiDigits,
  paymentMethodLabels,
  paymentProofSchema,
  paymentStatusLabels,
  type CardCheckoutDto,
  type CardCheckoutStartDto,
  type MyApplicationDetailDto,
  type MyPaymentDto,
  type PaymentInstructionsDto,
  type ProfileDto,
  whatsappUrl,
} from '@academy/shared';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { RadioGroup, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { inputClass } from '@/components/ui/input';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { claimAutoApply, storedCoupon } from '@/lib/coupon-link';
import { errorMessage } from '@/lib/errors';
import { currencyLabel, formatDate, formatMoney } from '@/lib/format';
import { trackFunnel } from '@/lib/funnel';
import { issuesToErrors } from '@/lib/zod-errors';
import { InstapayLink } from './InstapayLink';

const MAX = 5 * 1024 * 1024;

/** Today's date in the viewer's own timezone (not UTC), as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
const ACCEPT = ['image/jpeg', 'image/png', 'application/pdf'];

function CopyValue({ value }: { value: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const code = useRef<HTMLElement>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <code ref={code} className="ltr-embed min-w-0 break-all rounded bg-muted-bg px-2 py-1 text-sm font-semibold text-fg">{value}</code>
      <button
        type="button"
        className="min-h-9 rounded px-2 text-xs font-semibold text-primary hover:underline"
        onClick={() =>
          Promise.resolve(navigator.clipboard?.writeText(value) ?? Promise.reject(new Error('no clipboard')))
            .then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
            // Clipboard blocked (e.g. an in-app browser): select the value so it can be copied by hand.
            .catch(() => {
              if (!code.current) return;
              const range = document.createRange();
              range.selectNodeContents(code.current);
              window.getSelection()?.removeAllRanges();
              window.getSelection()?.addRange(range);
              setManual(true);
            })
        }
      >
        {copied ? t('payment.copied') : manual ? t('payment.copyManual') : t('payment.copy')}
      </button>
    </span>
  );
}

/** Polls after the student comes back from XPay: every 3 s, at most this many times. */
const CHECK_TRIES = 10;

/**
 * Online payment through XPay: the button that opens the hosted page, and, on the way back
 * (?checkout=return or ?checkout=failed), the outcome read back by the API from XPay.
 */
function OnlinePayment({
  applicationId,
  canPay,
  due,
  onPaid,
}: {
  applicationId: string;
  canPay: boolean;
  due: string;
  onPaid: () => void;
}) {
  const { locale, t } = useI18n();
  // Where XPay sent the student back to (read once; the address is cleaned when the notice is closed).
  const [returned, setReturned] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<CardCheckoutDto | null>(null);
  const [checking, setChecking] = useState(false);
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('checkout');
    setReturned(r === 'return' || r === 'failed' ? r : null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    if (returned === 'return') setChecking(true);
    const check = async () => {
      const c = await api<CardCheckoutDto | null>(`/me/applications/${applicationId}/card-checkout`).catch(() => null);
      if (cancelled) return;
      setCheckout(c);
      if (c?.status === 'PAID') {
        setChecking(false);
        onPaid();
        return;
      }
      // Only the return from XPay waits for an answer; an OPEN checkout may still be confirmed.
      if (returned === 'return' && c?.status === 'OPEN' && ++tries < CHECK_TRIES) {
        setTimeout(check, 3000);
        return;
      }
      if (returned === 'return' && c?.status === 'OPEN') setSlow(true);
      setChecking(false);
    };
    void check();
    return () => {
      cancelled = true;
    };
    // onPaid is stable enough: run once per application and return.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId, returned]);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api<CardCheckoutStartDto>(`/me/applications/${applicationId}/card-checkout`, { method: 'POST', json: { locale } });
      window.location.assign(url);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      const known = code ? t(`payment.errors.${code}`) : '';
      setError(known && known !== `payment.errors.${code}` ? known : errorMessage(err, t));
      setBusy(false);
    }
  }

  // The outcome message, if there is one to show.
  const status = checkout?.status;
  let notice: { tone: 'success' | 'info' | 'warning' | 'danger'; text: string } | null = null;
  if (checking) notice = { tone: 'info', text: t('payment.online.checking') };
  else if (status === 'PAID' && returned) notice = { tone: 'success', text: t('payment.online.paid') };
  else if (status === 'PENDING') notice = { tone: 'info', text: t('payment.online.pending') };
  else if (status === 'NEEDS_REFUND') notice = { tone: 'warning', text: t('payment.online.needsRefund') };
  else if (slow) notice = { tone: 'info', text: t('payment.online.checkingSlow') };
  else if (returned === 'failed' || (returned && status === 'FAILED')) notice = { tone: 'danger', text: t('payment.online.failed') };
  else if (returned && status === 'EXPIRED') notice = { tone: 'warning', text: t('payment.online.expired') };

  const showButton = canPay && !checking;
  return (
    <>
      {notice && (
        <Alert tone={notice.tone} className="mt-4">
          {notice.text}
          {returned && !checking && (
            <>
              {' '}
              <button type="button" className="font-semibold underline" onClick={() => {
                  window.history.replaceState(null, '', window.location.pathname);
                  setReturned(null);
                  setSlow(false);
                }}>
                {t('common.close')}
              </button>
            </>
          )}
        </Alert>
      )}
      {showButton && (
        <div className="mt-4 rounded-lg border border-line bg-card p-4">
          <p className="font-semibold text-fg">{t('payment.online.title')}</p>
          <p className="mt-1 text-sm">{t('payment.online.body')}</p>
          <p className="mt-1 text-xs text-muted">{t('payment.online.feeNote')}</p>
          {error && (
            <Alert tone="danger" className="mt-3">
              {error}
            </Alert>
          )}
          <Button type="button" size="lg" variant="accent" className="mt-3" loading={busy} onClick={pay}>
            {busy ? t('payment.online.redirecting') : t('payment.online.button', { amount: due })}
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * The coupon field: a code from the course team lowers the amount due for every payment method.
 * Shown only when the course has a coupon that can be used now (or one is already applied).
 */
function CouponField({
  applicationId,
  applied,
  currency,
  onChange,
}: {
  applicationId: string;
  applied: { code: string; discount: number } | null;
  currency: string;
  onChange: () => void;
}) {
  const { locale, t } = useI18n();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(method: 'POST' | 'DELETE', value = code) {
    setBusy(true);
    setError(null);
    try {
      await api(`/me/applications/${applicationId}/coupon`, method === 'POST' ? { method, json: { code: value } } : { method });
      setCode('');
      onChange();
    } catch (err) {
      const c = err instanceof ApiError ? err.code : undefined;
      const known = c ? t(`payment.coupon.errors.${c}`) : '';
      setError(known && known !== `payment.coupon.errors.${c}` ? known : errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  // A code from a shared link (?coupon=…): fill it in and apply it once.
  useEffect(() => {
    if (applied) return;
    const remembered = storedCoupon();
    if (!remembered) return;
    setCode(remembered);
    if (claimAutoApply(applicationId, remembered)) void run('POST', remembered);
    // Once per application and code (claimAutoApply), so `run` need not be a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId, applied]);

  if (applied) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span>
          {t('payment.coupon.applied', { discount: formatMoney(applied.discount, currency, locale) })}{' '}
          <strong className="font-mono" dir="ltr">
            {applied.code}
          </strong>
        </span>
        <button type="button" className="font-semibold underline disabled:opacity-60" disabled={busy} onClick={() => run('DELETE')}>
          {t('payment.coupon.remove')}
        </button>
        {error && <p className="w-full text-danger">{error}</p>}
      </div>
    );
  }
  return (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim()) void run('POST');
      }}
    >
      <label htmlFor="coupon-code" className="block text-sm font-medium text-fg">
        {t('payment.coupon.label')}
      </label>
      <div className="mt-1 flex max-w-sm gap-2">
        <input
          id="coupon-code"
          className={inputClass}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          dir="ltr"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'coupon-error' : undefined}
        />
        <Button type="submit" variant="secondary" loading={busy}>
          {t('payment.coupon.apply')}
        </Button>
      </div>
      {error && (
        <p id="coupon-error" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

/**
 * Payment step of a paid application: online payment through XPay when it's on, the manual
 * transfer instructions (from admin Settings), proof upload, and the history of submissions.
 */
export function PaymentSection({ app, onChanged }: { app: MyApplicationDetailDto; onChanged: () => void }) {
  const { locale, t } = useI18n();
  const [info, setInfo] = useState<PaymentInstructionsDto | null>(null);
  const [payments, setPayments] = useState<MyPaymentDto[]>([]);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const canSubmit = app.status === 'AWAITING_PAYMENT' || app.status === 'PAYMENT_REJECTED';

  const [method, setMethod] = useState<string>('INSTAPAY');
  const [amount, setAmount] = useState('');
  const [transactionRef, setRef] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [paidAt, setPaidAt] = useState(localToday);
  const [loadError, setLoadError] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const dueSeen = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Admin → Analytics: the student reached the payment step (once per visit, while payment is due).
  useEffect(() => {
    if (canSubmit) trackFunnel(app.course.slug, 'PAYMENT_PAGE_VIEW');
  }, [canSubmit, app.course.slug]);

  const load = useCallback(() => {
    setLoadError(false);
    api<PaymentInstructionsDto>(`/me/applications/${app.id}/payment-instructions`)
      .then((i) => {
        setInfo(i);
        // Offer only the methods the academy has set up.
        setMethod((m) => (i.methods.includes(m as 'INSTAPAY') ? m : (i.methods[0] ?? 'INSTAPAY')));
        setAmount((a) => a || String(i.amount));
        // The amount due changed (a coupon was applied or removed): prefill the new one.
        if (dueSeen.current !== null && dueSeen.current !== i.amount) setAmount(String(i.amount));
        dueSeen.current = i.amount;
        // Deep links (#payment-title from the dashboard) can only scroll once this has rendered.
        if (window.location.hash === '#payment-title') {
          requestAnimationFrame(() => document.getElementById('payment-title')?.scrollIntoView({ block: 'start' }));
        }
      })
      .catch(() => setLoadError(true));
    api<MyPaymentDto[]>(`/me/applications/${app.id}/payments`).then(setPayments).catch(() => undefined);
    api<ProfileDto>('/me/profile')
      .then((p) => setGoogleEmail(p.googleEmail))
      .catch(() => undefined);
  }, [app.id]);
  useEffect(load, [load]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const fields = { method, amount, transactionRef, senderName, senderPhone, paidAt };
    const parsed = paymentProofSchema.safeParse(fields);
    const fileError = !file
      ? t('payment.errors.FILE_REQUIRED')
      : file.size > MAX
        ? t('payment.errors.FILE_TOO_LARGE')
        : file.type && !ACCEPT.includes(file.type)
          ? t('payment.errors.FILE_TYPE')
          : null;
    const next = parsed.success ? {} : issuesToErrors(parsed.error.issues, t);
    if (fileError) next.screenshot = fileError;
    if (Object.keys(next).length) {
      setErrors(next);
      setFormError(t('forms.fixErrors'));
      setAttempt((n) => n + 1);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#payment-form [aria-invalid="true"]')?.focus());
      return;
    }
    setErrors({});
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    body.append('screenshot', file!);
    setBusy(true);
    try {
      await api(`/me/applications/${app.id}/payments`, { method: 'POST', body });
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      load();
      onChanged();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (err instanceof ApiError && err.errors.length) {
        setErrors(Object.fromEntries(err.errors.map((x) => [x.path, t('forms.errors.invalid')])));
      }
      const known = code ? t(`payment.errors.${code}`) : '';
      setFormError(known && known !== `payment.errors.${code}` ? known : errorMessage(err, t));
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <Alert tone="danger" className="mt-8">
        {t('errors.generic')}{' '}
        <button type="button" className="font-semibold underline" onClick={load}>
          {t('payment.retry')}
        </button>
      </Alert>
    );
  }
  if (!info) return null;
  // A Coming soon course takes no payment yet, even from applicants who were already asked to pay.
  const payable = canSubmit && !info.paymentsPaused;
  const due = formatMoney(info.amount, info.currency, locale);
  function onPaidOnline() {
    load();
    onChanged();
  }
  const [termsBefore, termsMiddle, termsAfter] = t('payment.policyNote').split(/\{terms\}|\{refund\}/);

  return (
    <section aria-labelledby="payment-title" className="mt-8 space-y-5">
      <h2 id="payment-title" className="text-xl">
        {t('payment.title')}
      </h2>

      {canSubmit && info.paymentsPaused && <Alert tone="info">{t('payment.paused')}</Alert>}

      {payable && (
        <div className="rounded-card border border-accent/40 bg-accent-soft/40 p-5">
          <p className="text-sm text-muted">{t('payment.amountDue')}</p>
          <p className="text-3xl font-semibold text-fg">
            {due}
            {info.coupon && (
              <s className="ms-3 inline-block whitespace-nowrap text-base font-normal text-muted">{formatMoney(info.listPrice, info.currency, locale)}</s>
            )}
          </p>
          {info.couponsAvailable && <CouponField applicationId={app.id} applied={info.coupon} currency={info.currency} onChange={load} />}
          {info.cardEnabled && (
            <>
              <OnlinePayment applicationId={app.id} canPay={payable} due={due} onPaid={onPaidOnline} />
              <h3 className="mt-6 text-base">{t('payment.online.or')}</h3>
              <p className="mt-1 text-sm text-muted">{t('payment.online.orBody')}</p>
            </>
          )}
          <h3 className="mt-4 text-base">{t('payment.howTo')}</h3>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm">
            <li>{t('payment.step1', { amount: due })}</li>
            <li>{t('payment.step2')}</li>
            <li>{t('payment.step3')}</li>
          </ol>
          {info.methods.length > 0 && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {info.methods.includes('INSTAPAY') && (
                <div className="min-w-0 rounded-lg border border-line bg-card p-4">
                  <p className="font-semibold text-fg">{t('payment.instapay')}</p>
                  <p className="mt-2 text-xs text-muted">{t('payment.handle')}</p>
                  {isInstapayLink(info.instapayHandle) ? (
                    // A payment link (ipn.eg…) opens the InstaPay app: tap it instead of copying it.
                    <a href={info.instapayHandle} target="_blank" rel="noopener noreferrer" dir="ltr" className="mt-1 block break-all text-sm font-semibold text-accent underline">
                      {info.instapayHandle}
                    </a>
                  ) : (
                    <CopyValue value={info.instapayHandle} />
                  )}
                  {info.instapayName && (
                    <>
                      <p className="mt-2 text-xs text-muted">{t('payment.accountName')}</p>
                      <p className="break-words text-sm">{info.instapayName}</p>
                    </>
                  )}
                  <InstapayLink link={info.instapayLink} qr={info.instapayQr} className="mt-3" />
                </div>
              )}
              {info.methods.includes('VODAFONE_CASH') && (
                <div className="rounded-lg border border-line bg-card p-4">
                  <p className="font-semibold text-fg">{t('payment.vodafone')}</p>
                  <p className="mt-2 text-xs text-muted">{t('payment.number')}</p>
                  <CopyValue value={info.vodafoneCashNumber} />
                  {info.vodafoneCashName && (
                    <>
                      <p className="mt-2 text-xs text-muted">{t('payment.accountName')}</p>
                      <p className="text-sm">{info.vodafoneCashName}</p>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          {googleEmail && (
            <Alert tone="info" className="mt-4">
              {t('payment.driveNote', { email: googleEmail })}{' '}
              <Link href={`/${locale}/profile?tab=core`} className="font-semibold underline">
                {t('common.edit')}
              </Link>
            </Alert>
          )}
          <p className="mt-3 text-xs text-muted">
            {termsBefore}
            <Link href={`/${locale}/terms`} className="underline">
              {t('footer.terms')}
            </Link>
            {termsMiddle}
            <Link href={`/${locale}/refund-policy`} className="underline">
              {t('footer.refund')}
            </Link>
            {termsAfter}
          </p>
        </div>
      )}

      {app.status === 'PAYMENT_SUBMITTED' && <Alert tone="success">{t('payment.submitted')}</Alert>}

      {payable && !info.configured && <Alert tone="warning">{t('payment.notConfigured')}</Alert>}

      {payable && info.configured && (
        <form id="payment-form" onSubmit={onSubmit} noValidate className="space-y-5 rounded-card border border-line bg-card p-5 sm:p-6">
          <h3 className="text-lg">{t('payment.formTitle')}</h3>
          {formError && (
            <Alert key={attempt} tone="danger">
              {formError}
            </Alert>
          )}
          <RadioGroup
            legend={t('payment.method')}
            required
            value={method}
            onChange={setMethod}
            options={info.methods.map((m) => ({ value: m, label: paymentMethodLabels[m][locale] }))}
            error={errors.method}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            {/* Text, not type=number: number inputs drop digits typed on an Arabic keyboard (١٥٠٠); the schema converts them. */}
            <TextField
              label={t('payment.amountIn', { currency: currencyLabel(info.currency, locale) })}
              required
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              value={amount}
              onChange={(v) => setAmount(asciiDigits(v))}
              error={errors.amount}
            />
            <TextField label={t('payment.paidAt')} required type="date" value={paidAt} onChange={setPaidAt} error={errors.paidAt} max={localToday()} />
            <TextField
              label={t('payment.transactionRef')}
              hint={t('payment.transactionRefHint')}
              required
              dir="ltr"
              autoComplete="off"
              value={transactionRef}
              onChange={setRef}
              error={errors.transactionRef}
            />
            <TextField label={t('payment.senderName')} required value={senderName} onChange={setSenderName} error={errors.senderName} />
            <TextField label={t('payment.senderPhone')} required dir="ltr" value={senderPhone} onChange={setSenderPhone} error={errors.senderPhone} />
          </div>
          <div>
            <label htmlFor="payment-file" className="mb-1.5 block text-sm font-semibold text-fg">
              {t('payment.screenshot')} <span className="text-danger" aria-hidden>*</span>
            </label>
            <input
              id="payment-file"
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              aria-invalid={errors.screenshot ? true : undefined}
              aria-required="true"
              aria-describedby={errors.screenshot ? 'payment-file-hint payment-file-error' : 'payment-file-hint'}
              className="block w-full text-sm file:me-3 file:min-h-11 file:rounded-full file:border-0 file:bg-ink file:px-5 file:font-medium file:text-white"
            />
            <p id="payment-file-hint" className="mt-1 text-xs text-muted">
              🔒 {t('payment.screenshotHint')}
            </p>
            {errors.screenshot && (
              <p id="payment-file-error" className="mt-1 text-sm font-medium text-danger">
                {errors.screenshot}
              </p>
            )}
          </div>
          <Button type="submit" size="lg" variant="accent" loading={busy}>
            {t('payment.submit')}
          </Button>
        </form>
      )}

      {payments.length > 0 && (
        <div>
          <h3 className="text-base">{t('payment.history')}</h3>
          <ul className="mt-3 divide-y divide-line rounded-card border border-line bg-card">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 p-4 text-sm">
                <div>
                  <p className="font-semibold text-fg">
                    {paymentMethodLabels[p.method][locale]} · {formatMoney(p.amount, p.currency, locale)}
                  </p>
                  <p className="text-xs text-muted">
                    <span className="ltr-embed">{p.transactionRef}</span> · {formatDate(p.paidAt, locale)}
                  </p>
                  {p.rejectionReason && <p className="mt-1 text-danger">{t('payment.rejectedReason', { reason: p.rejectionReason })}</p>}
                </div>
                <Badge tone={p.status === 'APPROVED' ? 'success' : p.status === 'REJECTED' ? 'danger' : 'info'}>
                  {paymentStatusLabels[p.status][locale]}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">
        {info.supportEmail || info.supportWhatsapp ? t('payment.helpPrefix') : t('payment.helpNoContact')}{' '}
        {info.supportEmail && (
          <a href={`mailto:${info.supportEmail}`} className="ltr-embed font-semibold text-primary underline underline-offset-2">
            {info.supportEmail}
          </a>
        )}
        {info.supportEmail && info.supportWhatsapp && ` ${t('common.or')} `}
        {info.supportWhatsapp && (
          <a href={whatsappUrl(info.supportWhatsapp)} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">
            WhatsApp
          </a>
        )}
        {!info.supportEmail && !info.supportWhatsapp && (
          <Link href={`/${locale}/contact`} className="font-semibold text-primary underline underline-offset-2">
            {t('footer.contact')}
          </Link>
        )}
      </p>
    </section>
  );
}
