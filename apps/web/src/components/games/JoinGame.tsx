'use client';

import { liveGameJoinSchema } from '@academy/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { GameStage } from './game-ui';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

/** /play: enter the PIN shown on the host's screen (or open /play?pin=123456 from its link). */
export function JoinGame() {
  const search = useSearchParams();
  const { t } = useI18n();
  return (
    <RequireAuth>
      {() => (
        <GameStage>
          <div className="mx-auto flex max-w-md flex-col items-center gap-6 px-4 py-12 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/stickers/n2-octopus-laptop.webp"
              alt=""
              width={150}
              height={150}
              className="g-float-idle drop-shadow-[0_12px_24px_rgb(0_0_0/0.4)]"
            />
            <h1 className="g-rise text-3xl text-white sm:text-4xl">{t('games.join.title')}</h1>
            <p className="text-soft">{t('games.join.intro')}</p>
            <div className="glass w-full rounded-3xl p-5">
              <JoinForm initialPin={(search.get('pin') ?? '').replace(/\D/g, '').slice(0, 6)} />
            </div>
          </div>
        </GameStage>
      )}
    </RequireAuth>
  );
}

export function JoinForm({
  initialPin = '',
  compact,
  disabled,
}: {
  initialPin?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pin, setPin] = useState(initialPin);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!liveGameJoinSchema.safeParse({ pin }).success) {
      setError(t('games.join.badPin'));
      return;
    }
    setBusy(true);
    try {
      const { gameId } = await api<{ gameId: string }>('/live-games/join', {
        method: 'POST',
        json: { pin },
      });
      router.push(`/${locale}/play/${gameId}`);
    } catch (err) {
      setError(errorMessage(err, t));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full space-y-3" noValidate>
      <label className="block">
        <span className={compact ? 'sr-only' : 'mb-1 block text-start text-sm font-semibold'}>
          {t('games.join.pin')}
        </span>
        <input
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]*"
          maxLength={6}
          dir="ltr"
          value={pin}
          disabled={disabled}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder={t('games.join.pinPlaceholder')}
          aria-invalid={Boolean(error) || undefined}
          className="min-h-14 w-full rounded-lg border-2 border-line bg-card px-4 text-center text-2xl font-bold tracking-[0.4em] text-fg placeholder:text-base placeholder:font-normal placeholder:tracking-normal focus:border-primary focus:outline-none"
        />
      </label>
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={disabled}>
        {t('games.join.button')}
      </Button>
      {error && (
        <Alert tone="danger" className="text-start">
          {error}
        </Alert>
      )}
    </form>
  );
}
