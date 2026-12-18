'use client';

import Link from 'next/link';
import { type FormEvent, useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Alert } from '@/components/ui/Alert';
import { TextField } from '@/components/forms/fields';
import { Button, buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

/** Joined state per course, shared by the two copies of the CTA on a course page (side card and phone bar). */
const joined = new Map<string, boolean>();
/** Courses joined or left on this page visit: newer than a cached my-status answer. */
const changedHere = new Set<string>();
const listeners = new Set<() => void>();
function setJoined(slug: string, value: boolean) {
  joined.set(slug, value);
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Joined from elsewhere (the /notify page a signed-out visitor comes back to): show it on the course page at once. */
export function markWaitlistJoined(slug: string): void {
  changedHere.add(slug);
  setJoined(slug, true);
}

interface Props {
  slug: string;
  /** From my-status (signed in only). */
  interested?: boolean;
  /** Compact layout for the phone bar: the button opens the form on its own page. */
  compact?: boolean;
}

/**
 * "Notify me when it opens": the waiting list (interest form) for courses that aren't open.
 * Signed-in students give their WhatsApp number; visitors give a name, email and WhatsApp
 * without creating an account, and confirm the email through the link we send them.
 */
export function NotifyMe({ slug, interested, compact = false }: Props) {
  const { locale, t } = useI18n();
  const { user, loading } = useAuth();
  const isJoined = useSyncExternalStore(
    subscribe,
    () => joined.get(slug) ?? false,
    () => false,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) return setJoined(slug, false);
    if (interested !== undefined && !changedHere.has(slug)) setJoined(slug, interested);
  }, [slug, user, loading, interested]);

  async function leave() {
    setError(null);
    setBusy(true);
    try {
      await api(`/courses/${slug}/interest`, { method: 'DELETE' });
      changedHere.add(slug);
      setJoined(slug, false);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  if (user && isJoined) {
    return (
      <div className="space-y-2" aria-live="polite">
        <p className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-logo-green-soft px-4 text-center font-semibold text-success">
          <span aria-hidden>✓</span>
          {t('waitlist.joined')}
        </p>
        {!compact && <p className="text-center text-sm leading-relaxed text-muted">{t('waitlist.joinedNoteUser')}</p>}
        {error && (
          <Alert tone="danger" className="text-sm">
            {error}
          </Alert>
        )}
        <div className="text-center">
          <button
            type="button"
            onClick={leave}
            disabled={busy}
            className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-muted underline underline-offset-4 hover:text-fg"
          >
            {t('waitlist.leave')}
          </button>
        </div>
      </div>
    );
  }

  // The phone bar has no room for a form: it opens on its own page.
  if (compact) {
    return (
      <Link href={`/${locale}/courses/${slug}/notify`} className={buttonClass('accent', 'lg', 'w-full')}>
        {t('waitlist.cta')}
      </Link>
    );
  }

  if (open) return <NotifyForm slug={slug} />;

  return (
    <div className="space-y-2">
      <Button variant="accent" size="lg" className="w-full" onClick={() => setOpen(true)}>
        {t('waitlist.cta')}
      </Button>
      <p className="text-center text-sm leading-relaxed text-muted">{user ? t('waitlist.noteUser') : t('waitlist.noteGuest')}</p>
    </div>
  );
}

/**
 * The interest form itself: WhatsApp for students, plus name and email for visitors. Used
 * under the course page's button and on /courses/<slug>/notify. `onJoined` runs when a
 * signed-in student is on the list (visitors still have to confirm their email).
 */
export function NotifyForm({ slug, onJoined }: { slug: string; onJoined?: () => void }) {
  const { locale, t } = useI18n();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  // Honeypot: hidden from people, filled in by bots.
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (user) {
        await api(`/courses/${slug}/interest`, { method: 'POST', json: { locale, whatsapp } });
        markWaitlistJoined(slug);
        onJoined?.();
      } else {
        await api(`/courses/${slug}/interest/guest`, { method: 'POST', json: { locale, name, email, whatsapp, website } });
        setSentTo(email.trim());
      }
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED' ? t('waitlist.verifyFirst', { email: user?.email ?? '' }) : errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <Alert tone="success" title={t('waitlist.checkEmailTitle')}>
        {t('waitlist.checkEmail', { email: sentTo })}
      </Alert>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <p className="font-medium text-fg">{t('waitlist.formTitle')}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">{t('waitlist.formIntro')}</p>
      </div>
      {!user && (
        <>
          <TextField label={t('waitlist.name')} required value={name} onChange={setName} maxLength={100} autoComplete="name" />
          <TextField label={t('waitlist.email')} required type="email" dir="ltr" value={email} onChange={setEmail} maxLength={254} autoComplete="email" />
        </>
      )}
      <TextField
        label={t('waitlist.whatsapp')}
        hint={t('waitlist.whatsappHint')}
        required
        type="tel"
        dir="ltr"
        value={whatsapp}
        onChange={setWhatsapp}
        maxLength={40}
        autoComplete="tel"
      />
      <div aria-hidden className="sr-only">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>
      {error && (
        <Alert tone="danger" className="text-sm">
          {error}
        </Alert>
      )}
      <Button type="submit" variant="accent" size="lg" className="w-full" loading={busy}>
        {t('waitlist.submit')}
      </Button>
      <p className="text-center text-sm leading-relaxed text-muted">{user ? t('waitlist.noteUser') : t('waitlist.noteGuest')}</p>
    </form>
  );
}
