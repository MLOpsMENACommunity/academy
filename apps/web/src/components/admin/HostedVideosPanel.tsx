'use client';

import { HOSTED_VIDEO_MAX_BYTES, HOSTED_VIDEO_TYPES, type AdminHostedVideoDto, type HostedVideoType, type HostedVideoUploadDto } from '@academy/shared';
import { useCallback, useEffect, useId, useState, type ChangeEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

/** PUTs the file to the signed link, reporting progress (fetch can't report upload progress). */
function putFile(url: string, file: File, contentType: string, onProgress: (ratio: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Upload failed (network or storage CORS)'));
    xhr.send(file);
  });
}

/**
 * Self-paced courses, Sessions tab: lesson videos the academy hosts (paid courses). The file goes
 * from this browser straight to the private storage; the lesson then plays it in the academy's
 * own player, with the same rules as YouTube lessons, instead of its YouTube link.
 */
export function HostedVideosPanel({ courseId, revision }: { courseId: string; revision: string }) {
  const { t, locale } = useI18n();
  const h = (k: string, p?: Record<string, string | number>) => t(`admin.hostedVideos.${k}`, p);
  const headingId = useId();
  const [lessons, setLessons] = useState<AdminHostedVideoDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState<{ sessionId: string; percent: number } | null>(null);
  const base = `/admin/courses/${courseId}/videos`;

  const load = useCallback(() => {
    api<AdminHostedVideoDto[]>(base)
      .then(setLessons)
      .catch((err) => setError(errorMessage(err, t)));
  }, [base, t]);
  // `revision` changes when lessons are added, removed or renumbered in the Sessions editor.
  useEffect(load, [load, revision]);

  async function upload(lesson: AdminHostedVideoDto, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    setError(null);
    setNotice(null);
    if (!file) return;
    const contentType = file.type as HostedVideoType;
    if (!HOSTED_VIDEO_TYPES.includes(contentType)) return setError(h('badType'));
    if (file.size > HOSTED_VIDEO_MAX_BYTES) return setError(h('tooBig'));
    setUploading({ sessionId: lesson.sessionId, percent: 0 });
    try {
      const link = await api<HostedVideoUploadDto>(`${base}/${lesson.sessionId}/upload`, { method: 'POST', json: { contentType, size: file.size } });
      await putFile(link.url, file, link.contentType, (r) => setUploading({ sessionId: lesson.sessionId, percent: Math.round(r * 100) }));
      setLessons(await api<AdminHostedVideoDto[]>(`${base}/${lesson.sessionId}`, { method: 'PUT', json: { key: link.key } }));
      setNotice(h('uploaded', { n: lesson.lesson }));
    } catch (err) {
      setError(err instanceof ApiError ? errorMessage(err, t) : h('uploadFailed'));
    } finally {
      setUploading(null);
    }
  }

  async function remove(lesson: AdminHostedVideoDto) {
    if (!window.confirm(h('confirmRemove', { n: lesson.lesson }))) return;
    setError(null);
    setNotice(null);
    try {
      setLessons(await api<AdminHostedVideoDto[]>(`${base}/${lesson.sessionId}`, { method: 'DELETE' }));
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  return (
    <Card className="mt-6">
      <section aria-labelledby={headingId} className="flex flex-col gap-4">
        <h3 id={headingId} className="text-lg font-semibold">
          {h('title')}
        </h3>
        <p className="text-sm text-muted">{h('intro', { max: Math.round(HOSTED_VIDEO_MAX_BYTES / 1024 ** 3) })}</p>
        {error && <Alert tone="danger">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        {lessons && lessons.length === 0 && <p className="text-sm text-muted">{h('noLessons')}</p>}
        <ul className="flex flex-col divide-y divide-line">
          {lessons?.map((l) => {
            const busy = uploading?.sessionId === l.sessionId;
            const title = (locale === 'ar' && l.titleAr) || l.titleEn;
            return (
              <li key={l.sessionId} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{h('lesson', { n: l.lesson, title })}</p>
                  <p className="text-xs text-muted">{l.hosted ? h('hosted') : l.youtube ? h('youtubeOnly') : h('none')}</p>
                </div>
                {busy ? (
                  <p role="status" className="text-sm text-primary">
                    {h('uploading', { percent: uploading.percent })}
                  </p>
                ) : (
                  <>
                    <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-3 text-sm font-semibold ${uploading ? 'pointer-events-none opacity-50' : ''}`}>
                      {l.hosted ? h('replace') : h('upload')}
                      <input type="file" accept={HOSTED_VIDEO_TYPES.join(',')} className="sr-only" disabled={Boolean(uploading)} onChange={(e) => upload(l, e)} />
                    </label>
                    {l.hosted && (
                      <Button type="button" size="sm" variant="ghost" disabled={Boolean(uploading)} onClick={() => remove(l)}>
                        {h('remove')}
                      </Button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </Card>
  );
}
