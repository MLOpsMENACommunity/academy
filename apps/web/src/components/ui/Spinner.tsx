'use client';

import { useI18n } from '@/i18n/client';
import { LogoLoader } from './LogoLoader';

export function PageSpinner() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-[40vh] place-items-center" role="status">
      <LogoLoader className="w-24" />
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}

/**
 * Suspense fallback for client-rendered forms: holds roughly the form's height
 * so the footer doesn't jump when the form appears (layout shift).
 */
export function ReservedSpace({ className }: { className: string }) {
  return <div aria-hidden className={`mx-auto w-full max-w-md ${className}`} />;
}
