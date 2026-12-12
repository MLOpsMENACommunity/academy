import Script from 'next/script';
import type { Locale } from '@academy/shared';

/**
 * The MLOps MENA chat assistant (AgentSpace Website Chat). The same agent runs on
 * mlopsmena.com, so visitors get one assistant across the community site and the academy.
 *
 * Both values are public by design: they are in every page's HTML and AgentSpace only
 * accepts them from the domains allowed in the agent's Deploy tab (mlopsmena.com,
 * www.mlopsmena.com, academy.mlopsmena.com). The script draws its launcher in its own
 * Shadow DOM, so it does not touch the academy's styles. Its origin is allowed in the CSP
 * (next.config.ts). Empty values switch the widget off.
 */
export const chatWidget = {
  src: 'https://agentspace.pro/widget.js',
  agentId: '08e63430-402c-4fd1-83aa-eb0b2dd3ee71',
  token: 'c74c9a0950101fe32775884200f5eef4',
} as const;

export function ChatWidget({ locale }: { locale: Locale }) {
  if (!chatWidget.agentId || !chatWidget.token) return null;
  return (
    <Script
      src={chatWidget.src}
      data-agent-id={chatWidget.agentId}
      data-token={chatWidget.token}
      data-locale={locale}
      // The launcher sits on the page's end side: right in English, left in Arabic.
      data-position={locale === 'ar' ? 'bottom-left' : 'bottom-right'}
      strategy="afterInteractive"
    />
  );
}
