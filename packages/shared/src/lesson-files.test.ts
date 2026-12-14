import { describe, expect, it } from 'vitest';
import { lessonFileAttachSchema, lessonFileExtension, lessonFileUploadSchema } from './lesson-files';

describe('lesson files', () => {
  it('accepts only the listed types, by extension, in any case', () => {
    expect(lessonFileExtension('Week 1.PDF')).toBe('pdf');
    expect(lessonFileExtension('lab.ipynb')).toBe('ipynb');
    expect(lessonFileExtension('setup.exe')).toBeNull();
    expect(lessonFileExtension('noext')).toBeNull();
    expect(lessonFileExtension('notes.constructor')).toBeNull();
    expect(lessonFileExtension('x.tostring')).toBeNull();
  });

  it('refuses paths, control characters and files over 100 MB', () => {
    expect(lessonFileUploadSchema.safeParse({ fileName: 'a.pdf', size: 10 }).success).toBe(true);
    expect(lessonFileUploadSchema.safeParse({ fileName: '../a.pdf', size: 10 }).success).toBe(false);
    expect(lessonFileUploadSchema.safeParse({ fileName: 'a\u0007.pdf', size: 10 }).success).toBe(false);
    expect(lessonFileUploadSchema.safeParse({ fileName: 'a.pdf', size: 100 * 1024 ** 2 + 1 }).success).toBe(false);
  });

  it('attaches only keys under lesson-files/', () => {
    const ok = { key: 'lesson-files/0b1e8c7a-1111-4222-8333-444455556666.pdf', fileName: 'a.pdf', labelEn: 'Slides' };
    expect(lessonFileAttachSchema.parse(ok)).toMatchObject({ labelAr: '' });
    expect(lessonFileAttachSchema.safeParse({ ...ok, key: 'videos/0b1e8c7a-1111-4222-8333-444455556666.mp4' }).success).toBe(false);
  });
});
