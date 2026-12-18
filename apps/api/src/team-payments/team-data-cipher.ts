import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM for the team's payment details. A stored value is `v1.<iv>.<tag>.<ciphertext>`
 * (base64url), so a wrong key or a changed byte fails to decrypt instead of returning garbage.
 * The row's email is bound in as associated data: a value copied onto another person's row
 * does not decrypt.
 */
export class TeamDataCipher {
  constructor(private readonly key: Buffer) {
    if (key.length !== 32) throw new Error('TEAM_DATA_KEY must be 32 bytes');
  }

  encrypt(plain: string, email: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.key, iv);
    c.setAAD(Buffer.from(email));
    const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
  }

  /** The plain text, or null when the value can't be decrypted with this key. */
  decrypt(stored: string, email: string): string | null {
    try {
      const [v, iv, tag, body] = stored.split('.');
      if (v !== 'v1' || !iv || !tag || body === undefined) return null;
      const d = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
      d.setAAD(Buffer.from(email));
      d.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
    } catch {
      return null;
    }
  }
}
