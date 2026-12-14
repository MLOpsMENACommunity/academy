'use client';

import {
  LESSON_FILE_MAX_BYTES,
  LESSON_FILE_TYPES,
  LESSON_FILES_PER_LESSON,
  lessonFileExtension,
  type LessonFileDto,
  type LessonFileUploadDto,
} from '@academy/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { TextField } from '@/components/forms/fields';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatBytes } from '@/lib/format';

const ACCEPT = Object.keys(LESSON_FILE_TYPES)
  .map((e) => `.${e}`)
  .join(',');

/** PUTs the file to the signed link, reporting progress (fetch can't report upload progress). */
function putFile(
  url: string,
  file: File,
  contentType: string,
  onProgress: (ratio: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status})`));
    xhr.onerror = () => reject(new Error('Upload failed (network or storage CORS)'));
    xhr.send(file);
  });
}

/**
 * A lesson's files (slides, PDFs, notebooks, starter code), under the lesson's edit form. The file
 * goes from this browser straight to the academy's private storage; enrolled students download it
 * from the lesson.
 */
export function LessonFilesPanel({ courseId, sessionId }: { courseId: string; sessionId: string }) {
  const { locale, t } = useI18n();
  const f = (k: string, p?: Record<string, string | number>) => t(`admin.lessonFiles.${k}`, p);
  const headingId = useId();
  const base = `/admin/courses/${courseId}/sessions/${sessionId}/files`;
  const [files, setFiles] = useState<LessonFileDto[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [labelEn, setLabelEn] = useState('');
  const [labelAr, setLabelAr] = useState('');
  const [percent, setPercent] = useState<number | null>(null);
  // The English label was filled from the file's name (so picking another file replaces it).
  const [autoLabel, setAutoLabel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<LessonFileDto[]>(base)
      .then(setFiles)
      .catch((err: unknown) => setError(errorMessage(err, t)));
  }, [base, t]);

  function pick(picked: File | undefined) {
    setError(null);
    if (!picked) return setFile(null);
    if (!lessonFileExtension(picked.name)) {
      if (input.current) input.current.value = '';
      return setError(f('badType'));
    }
    if (picked.size > LESSON_FILE_MAX_BYTES) {
      if (input.current) input.current.value = '';
      return setError(f('tooBig'));
    }
    setFile(picked);
    // The file's name, without its extension, is a fair first label.
    if (!labelEn || autoLabel) {
      setLabelEn(picked.name.replace(/\.[^.]+$/, ''));
      setAutoLabel(true);
    }
  }

  async function upload(e: FormEvent) {
    e.preventDefault();
    if (!file || !labelEn.trim()) return;
    setError(null);
    setPercent(0);
    let uploaded: string | null = null;
    try {
      const link = await api<LessonFileUploadDto>(`${base}/upload`, {
        method: 'POST',
        json: { fileName: file.name, size: file.size },
      });
      await putFile(link.url, file, link.contentType, (r) => setPercent(Math.round(r * 100)));
      uploaded = link.key;
      setFiles(
        await api<LessonFileDto[]>(base, {
          method: 'POST',
          json: { key: link.key, fileName: file.name, labelEn, labelAr },
        }),
      );
      uploaded = null;
      setAutoLabel(false);
      setFile(null);
      setLabelEn('');
      setLabelAr('');
      if (input.current) input.current.value = '';
    } catch (err) {
      setError(err instanceof ApiError ? errorMessage(err, t) : f('uploadFailed'));
      // Uploaded but not attached: don't leave the file in storage (the server keeps it if attached).
      if (uploaded)
        api(`${base}/discard`, { method: 'POST', json: { key: uploaded } }).catch(() => undefined);
    } finally {
      setPercent(null);
    }
  }

  async function remove(x: LessonFileDto) {
    if (!window.confirm(f('confirmRemove', { name: x.fileName }))) return;
    setError(null);
    try {
      setFiles(await api<LessonFileDto[]>(`${base}/${x.id}`, { method: 'DELETE' }));
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  const full = (files?.length ?? 0) >= LESSON_FILES_PER_LESSON;
  return (
    <section aria-labelledby={headingId} className="mt-4 space-y-3 border-t border-line pt-4">
      <div>
        <h4 id={headingId} className="text-sm font-semibold text-fg">
          {f('title')}
        </h4>
        <p className="text-sm text-muted">{f('hint', { max: LESSON_FILES_PER_LESSON })}</p>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {files && files.length > 0 && (
        <ul className="divide-y divide-line-soft rounded-lg border border-line">
          {files.map((x) => (
            <li
              key={x.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium text-fg">
                  {locale === 'ar' ? x.labelAr : x.labelEn}
                </span>
                <span className="block text-muted" dir="ltr">
                  {x.fileName} · {formatBytes(x.size, locale)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => remove(x)}
                className="rounded border border-line px-2 py-1 text-xs text-danger"
              >
                {t('admin.common.delete')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <form onSubmit={upload} className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-fg sm:col-span-3">
            {f('file')}
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              onChange={(e) => pick(e.target.files?.[0])}
              className="text-sm font-normal text-body file:me-3 file:rounded-lg file:border file:border-line-button file:bg-card file:px-3 file:py-2 file:text-sm"
            />
          </label>
          {file && (
            <>
              <TextField
                label={f('labelEn')}
                required
                value={labelEn}
                onChange={(v) => {
                  setLabelEn(v);
                  setAutoLabel(false);
                }}
              />
              <TextField
                label={f('labelAr')}
                hint={f('labelArHint')}
                dir="rtl"
                value={labelAr}
                onChange={setLabelAr}
              />
              <div className="flex items-end">
                <Button type="submit" loading={percent !== null} disabled={!labelEn.trim()}>
                  {percent !== null ? f('uploading', { percent }) : f('upload')}
                </Button>
              </div>
            </>
          )}
        </form>
      )}
    </section>
  );
}
