'use client';

import { buttonClass } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';

/**
 * The InstaPay payment link set in Admin → Settings: a button that opens InstaPay on a phone,
 * and its QR code for someone looking at the page on a computer. Nothing without a link.
 */
export function InstapayLink({ link, qr, className = '' }: { link: string; qr: string | null; className?: string }) {
  const { t } = useI18n();
  if (!link) return null;
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <a href={link} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'sm', 'self-start')}>
        {t('payment.instapayOpen')}
      </a>
      {qr && (
        <figure className="flex flex-col items-start gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated data: URL, nothing to optimise */}
          <img src={qr} alt={t('payment.instapayQrAlt')} width={144} height={144} className="h-36 w-36 rounded-md border border-line bg-white" />
          <figcaption className="text-xs text-muted">{t('payment.instapayQrHint')}</figcaption>
        </figure>
      )}
    </div>
  );
}
