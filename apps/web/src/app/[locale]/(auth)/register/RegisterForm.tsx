'use client';

import { registerFormSchema, type MeResponse, type SignupRole } from '@academy/shared';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { AuthCard } from '@/components/auth/AuthCard';
import { useAuth } from '@/components/auth/AuthProvider';
import { GoogleButton } from '@/components/auth/GoogleButton';
import { initialSignupRole, RoleChooser } from '@/components/auth/RoleChooser';
import { SignedInForward, useHasSessionCookie } from '@/components/auth/SignedInForward';
import { CheckboxField, TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PageSpinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { issuesToErrors } from '@/lib/zod-errors';
import { useReturnTo, withReturnTo } from '@/lib/use-return-to';
import { useHashParam, useSearchParam } from '@/lib/use-search-param';
import { postLoginPath } from '../login/LoginForm';

export function RegisterForm({ googleEnabled }: { googleEnabled?: boolean }) {
  const { locale, t } = useI18n();
  const { user, loading, setUser } = useAuth();
  const sessionCookie = useHasSessionCookie();
  /** Where the account just created here goes (set with the user, so the render below forwards there). */
  const [registeredTarget, setRegisteredTarget] = useState<string | null>(null);
  const returnTo = useReturnTo();
  const [email, setEmail] = useState('');
  // Prefilled from an "Enrol by email" invitation link (#email=…, kept out of server logs); never overwrites typing.
  const emailParam = useHashParam('email');
  useEffect(() => {
    if (emailParam) setEmail((current) => current || emailParam);
  }, [emailParam]);
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asParam = useSearchParam('as');
  const [role, setRole] = useState<SignupRole>('STUDENT');
  useEffect(() => setRole(initialSignupRole(asParam)), [asParam]);
  const speaker = role === 'SPEAKER';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = registerFormSchema.safeParse({ fullName, email, password, acceptTerms, locale, returnTo, role });
    if (!parsed.success) {
      setFieldErrors(issuesToErrors(parsed.error.issues, t));
      return;
    }
    setFieldErrors({});
    setBusy(true);
    try {
      const me = await api<MeResponse>('/auth/register', { method: 'POST', json: parsed.data });
      // No onboarding first (the light sign-up): straight to where they were going (an event
      // check-in, a course), else their home. The rest of the profile is a nudge, filled in later.
      setRegisteredTarget(postLoginPath(me, locale, returnTo));
      setUser(me);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(false);
    }
  }

  // Signed in already, or just registered: never the form (a full page load forwards, see SignedInForward).
  if (user) return <SignedInForward target={registeredTarget ?? postLoginPath(user, locale, returnTo)} />;
  if (loading && sessionCookie) return <PageSpinner />;

  const terms = (
    <Link href={`/${locale}/terms`} className="text-primary underline" target="_blank">
      {t('footer.terms')}
    </Link>
  );
  const privacy = (
    <Link href={`/${locale}/privacy`} className="text-primary underline" target="_blank">
      {t('footer.privacy')}
    </Link>
  );
  const [before, middle, after] = t('auth.termsNotice').split(/\{terms\}|\{privacy\}/);

  return (
    <AuthCard title={t('auth.registerTitle')} subtitle={speaker ? t('auth.speakerRegisterSubtitle') : t('auth.registerSubtitle')}>
      <RoleChooser value={role} onChange={setRole} />
      {/* The API lands a speaker asking for nothing in particular on the speaker portal (landingPath). */}
      <GoogleButton returnTo={returnTo} enabled={googleEnabled} as={role} />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField
          label={t('profile.fields.fullNameEn')}
          autoComplete="name"
          required
          value={fullName}
          onChange={setFullName}
          hint={t('auth.fullNameHint')}
          error={fieldErrors.fullName}
        />
        <TextField
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={setEmail}
          error={fieldErrors.email}
        />
        <TextField
          label={t('auth.password')}
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={setPassword}
          hint={t('auth.passwordHint')}
          error={fieldErrors.password}
          minLength={10}
        />
        {/* The same consent as the profile's: its name is plain text, the links sit in its description. */}
        <CheckboxField
          checked={acceptTerms}
          onChange={setAcceptTerms}
          error={fieldErrors.acceptTerms}
          label={t('profile.fields.acceptTerms', { terms: t('footer.terms'), privacy: t('footer.privacy') })}
          hint={
            <>
              {terms}
              <span aria-hidden> · </span>
              {privacy}
            </>
          }
        />
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          {t('auth.registerCta')}
        </Button>
        {/* Continuing with Google creates the account without this form. */}
        <p className="text-xs text-muted">
          {before}
          {terms}
          {middle}
          {privacy}
          {after}
        </p>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {t('auth.haveAccount')}{' '}
        <Link href={withReturnTo(`/${locale}/login`, returnTo)} className="font-semibold text-primary hover:underline">
          {t('nav.login')}
        </Link>
      </p>
    </AuthCard>
  );
}
