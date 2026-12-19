import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { lookupShare } from './data';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'MLOps MENA Academy result';
export const dynamic = 'force-dynamic';

const ARABIC = /[\u0600-\u06ff]/;
const sticker = (name: string) =>
  readFile(join(process.cwd(), 'public/og', `${name}.png`)).then(
    (b) => `data:image/png;base64,${b.toString('base64')}`,
    () => null,
  );

/**
 * The picture LinkedIn shows for a shared result: a glass card on the academy's dark arena.
 * English only (the renderer doesn't shape Arabic): Arabic-only names and titles fall back to
 * generic words. A stopped or unknown share gets the generic card.
 */
export default async function OgImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await lookupShare(id).catch(() => null);
  const en = (s: string | undefined | null) => (s && !ARABIC.test(s) ? s : null);
  const name = en(card?.name) ?? 'An MLOps MENA student';
  const course = en(card?.course.titleEn);
  const big =
    !card ? 'MLOps MENA Academy' : card.kind === 'QUIZ' ? `${card.score}%` : card.kind === 'LIVE' ? `#${card.rank}` : card.score.toLocaleString('en');
  const line = !card
    ? 'Learn MLOps, together'
    : card.kind === 'QUIZ'
      ? `passed ${en(card.titleEn) ?? 'a quiz'}`
      : card.kind === 'LIVE'
        ? `of ${card.players} players in a live quiz game · ${card.right}/${card.total} right`
        : `points in the ${card.kind === 'DAILY' ? 'daily challenge' : card.kind === 'CUP' ? 'Friday Cup' : 'speed round'} · ${card.right}/${card.total} right`;
  const img = await sticker(card?.kind === 'QUIZ' ? 'c3-coffee-bean-rocket-deploy' : 'n7-i-love-mlops-mena');
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          padding: 56,
          color: 'white',
          backgroundColor: '#0c1220',
          backgroundImage:
            'radial-gradient(circle at 10% 0%, rgba(22,198,216,0.55), transparent 45%), radial-gradient(circle at 95% 60%, rgba(255,153,18,0.45), transparent 45%), radial-gradient(circle at 40% 110%, rgba(114,185,123,0.45), transparent 45%)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            padding: 48,
            borderRadius: 40,
            border: '2px solid rgba(255,255,255,0.25)',
            background: 'linear-gradient(135deg, rgba(255,255,255,0.16), rgba(255,255,255,0.05))',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', fontSize: 28, color: '#9fdde6', fontWeight: 600 }}>MLOps MENA Academy</div>
          <div style={{ display: 'flex', marginTop: 28, fontSize: name.length > 26 ? 52 : 64, fontWeight: 700 }}>{name}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 12 }}>
            <div style={{ display: 'flex', fontSize: 120, fontWeight: 800, color: '#ffe08a' }}>{big}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 32, color: '#e6ecf2', maxWidth: 760 }}>{line}</div>
          {course && <div style={{ display: 'flex', marginTop: 10, fontSize: 28, color: '#b9c4d0', maxWidth: 760 }}>{course}</div>}
          <div style={{ display: 'flex', marginTop: 'auto', height: 8, width: 420, gap: 8 }}>
            {['#16c6d8', '#72b97b', '#e5a13a', '#ff9912'].map((c) => (
              <div key={c} style={{ display: 'flex', flex: 1, background: c, borderRadius: 4 }} />
            ))}
          </div>
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} width={220} height={220} alt="" style={{ position: 'absolute', right: 40, bottom: 40, transform: 'rotate(-8deg)' }} />
          )}
        </div>
      </div>
    ),
    // Short cache: a stopped share's picture must not linger.
    { ...size, headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
