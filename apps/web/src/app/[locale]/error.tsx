'use client';

import { useEffect, useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { useI18n } from '@/i18n/client';
import { isChunkLoadError, reloadOnce } from '@/lib/chunk-error';

/**
 * A page that throws while rendering in the browser. The usual cause is a tab opened before a
 * deploy: its old JavaScript asks for page code the new server no longer has. That case reloads
 * the page once by itself; anything else shows a message with a reload button, inside the
 * site's header and footer, instead of Next's bare "Application error" screen.
 */
export default function PageError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  const [reloading, setReloading] = useState(() => isChunkLoadError(error));
  useEffect(() => {
    console.error(error);
    if (isChunkLoadError(error) && !reloadOnce()) setReloading(false);
  }, [error]);
  if (reloading) return null;
  return (
    <Container className="py-24 text-center">
      <h1 className="text-3xl">{t('errors.pageCrashTitle')}</h1>
      <p className="mt-3 text-muted">{t('errors.pageCrashBody')}</p>
      <button type="button" onClick={() => window.location.reload()} className={buttonClass('primary', 'md', 'mt-6')}>
        {t('errors.reload')}
      </button>
    </Container>
  );
}
