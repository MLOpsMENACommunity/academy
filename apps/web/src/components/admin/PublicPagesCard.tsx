'use client';

import { publicProfilePath } from '@academy/shared';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';

interface Row {
  userId: string;
  handle: string;
  name: string | null;
  email: string;
  enabled: boolean;
  hidden: boolean;
  updatedAt: string;
}

/** Admin → Points & badges → Public pages: students' published pages, with Take down / Restore. */
export function PublicPagesCard() {
  const { locale, t } = useI18n();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Row[]>('/admin/public-profiles')
      .then(setRows)
      .catch((e) => setError(errorMessage(e, t)));
  }, [t]);
  useEffect(load, [load]);

  const hide = async (r: Row, hidden: boolean) => {
    setBusy(r.userId);
    try {
      await api(`/admin/public-profiles/${r.userId}/hidden`, { method: 'PUT', json: { hidden } });
      load();
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <h2 className="text-xl">{t('admin.publicPages.title')}</h2>
      <p className="mt-1 max-w-3xl text-sm text-muted">{t('admin.publicPages.intro')}</p>
      {error && (
        <Alert tone="danger" className="mt-4">
          {error}
        </Alert>
      )}
      {!rows ? (
        <p className="mt-4 text-muted">{t('admin.common.loading')}</p>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-muted">{t('admin.publicPages.empty')}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line-soft rounded-xl border border-line">
          {rows.map((r) => (
            <li key={r.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-fg">
                  <bdi>{r.name ?? r.email}</bdi>{' '}
                  <a
                    href={publicProfilePath(locale, r.handle)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-normal text-primary hover:underline"
                    dir="ltr"
                  >
                    /u/{r.handle}
                  </a>
                </span>
                <span className="text-xs text-muted">
                  {r.hidden
                    ? t('admin.publicPages.hidden')
                    : r.enabled
                      ? t('admin.publicPages.live')
                      : t('admin.publicPages.off')}{' '}
                  · {formatDateTime(r.updatedAt, locale)}
                </span>
              </span>
              <Button
                type="button"
                size="sm"
                variant={r.hidden ? 'secondary' : 'danger'}
                loading={busy === r.userId}
                onClick={() => void hide(r, !r.hidden)}
              >
                {r.hidden ? t('admin.publicPages.restore') : t('admin.publicPages.takeDown')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
