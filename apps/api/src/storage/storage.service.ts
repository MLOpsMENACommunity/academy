import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

/** Signed URLs for payment screenshots, CVs and submitted files expire within 5 minutes. */
export const SIGNED_URL_TTL_SECONDS = 300;

/**
 * Hosted lesson videos (`CourseSession.videoKey`, under videos/): the player streams the file with
 * range requests for as long as the lesson lasts (up to ~3.5 hours, pauses included), so their
 * links live longer. They are signed only for the course's students and team, per page load.
 */
export const VIDEO_URL_TTL_SECONDS = 6 * 60 * 60;

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Private object storage (Cloudflare R2 in production, MinIO locally). The bucket is never
 * public; keys are random and never contain personal data. Images under media/ (course and
 * session covers, speaker photos) are served to everyone by the API (media/media.controller.ts).
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly s3: S3Client;
  /** Same bucket, but addressed by a host the browser can reach (differs only in Docker). */
  private readonly signer: S3Client;
  private readonly bucket: string;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.bucket = env.S3_BUCKET;
    const client = (endpoint: string | undefined) =>
      new S3Client({
        region: env.S3_REGION,
        endpoint,
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
        credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
      });
    this.s3 = client(env.S3_ENDPOINT);
    this.signer = env.S3_PUBLIC_ENDPOINT ? client(env.S3_PUBLIC_ENDPOINT) : this.s3;
  }

  async onModuleInit(): Promise<void> {
    if (!this.env.S3_CREATE_BUCKET) return;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Created bucket ${this.bucket}`);
      } catch (err) {
        this.logger.warn(`Could not create bucket ${this.bucket}: ${(err as Error).message}`);
      }
    }
  }

  /**
   * Stores a file under `<prefix>/<random>.<ext>` and returns the key. `share-cards`: the "I
   * attended …" images of community events (event-share/), public through the API by card id.
   */
  async put(prefix: 'payments' | 'cvs' | 'submissions' | 'certificates' | 'certificate-pdfs' | 'media' | 'share-cards' | 'profile-photos', body: Buffer, contentType: string): Promise<string> {
    const key = `${prefix}/${randomUUID()}.${EXT[contentType] ?? 'bin'}`;
    await this.s3.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
    return key;
  }

  /** Short-lived URL for admins to view a private file inline. */
  async signedUrl(key: string, ttlSeconds = SIGNED_URL_TTL_SECONDS): Promise<string> {
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({ Bucket: this.bucket, Key: key, ResponseContentDisposition: 'inline' }),
      { expiresIn: Math.min(ttlSeconds, SIGNED_URL_TTL_SECONDS) },
    );
  }

  /**
   * A signed upload link for a hosted lesson video: the admin's browser PUTs the file straight to
   * the bucket (no 5 GB body through the API). The bucket's CORS must allow PUT from the site.
   */
  async videoUploadUrl(contentType: 'video/mp4' | 'video/webm', size: number, ttlSeconds: number): Promise<{ key: string; url: string }> {
    const key = `videos/${randomUUID()}.${contentType === 'video/webm' ? 'webm' : 'mp4'}`;
    // Content-Length is signed too: the upload must be exactly the size declared (and checked).
    const url = await getSignedUrl(this.signer, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: size }), { expiresIn: ttlSeconds });
    return { key, url };
  }

  /** A signed upload link for a lesson file (lesson-files.ts); size and type are signed too. */
  async lessonFileUploadUrl(extension: string, contentType: string, size: number, ttlSeconds: number): Promise<{ key: string; url: string }> {
    const key = `lesson-files/${randomUUID()}.${extension}`;
    const url = await getSignedUrl(this.signer, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: size }), { expiresIn: ttlSeconds });
    return { key, url };
  }

  /** A short-lived link that downloads a lesson file under its own name. */
  async lessonFileUrl(key: string, fileName: string): Promise<string> {
    const disposition = `attachment; filename="${fileName.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
    return getSignedUrl(this.signer, new GetObjectCommand({ Bucket: this.bucket, Key: key, ResponseContentDisposition: disposition }), { expiresIn: SIGNED_URL_TTL_SECONDS });
  }

  /** The object's size, or null when it doesn't exist. */
  async size(key: string): Promise<number | null> {
    try {
      const out = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return out.ContentLength ?? 0;
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name === 'NoSuchKey' || name === 'NotFound') return null;
      throw err;
    }
  }

  /** A hosted lesson video's link, for the course player (VIDEO_URL_TTL_SECONDS). */
  async videoUrl(key: string): Promise<string> {
    return getSignedUrl(this.signer, new GetObjectCommand({ Bucket: this.bucket, Key: key, ResponseContentDisposition: 'inline' }), { expiresIn: VIDEO_URL_TTL_SECONDS });
  }

  /** The object's bytes, or null when it doesn't exist (e.g. a cached certificate PDF was removed). */
  async get(key: string): Promise<Buffer | null> {
    try {
      const out = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return out.Body ? Buffer.from(await out.Body.transformToByteArray()) : null;
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name === 'NoSuchKey' || name === 'NotFound') return null;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
