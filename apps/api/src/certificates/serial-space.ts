import type { Prisma } from '@prisma/client';

type Reader = Pick<Prisma.TransactionClient, 'certificate' | 'eventCertificate' | 'externalCertificate'>;

/**
 * Course certificates, community event certificates and the certificates imported from before the
 * academy share one ID space: the public page (/certificates/{serial}) looks a serial up in all of
 * them, so a new serial must not be taken in any. Each table's unique index still guards its own.
 */
export async function serialInUse(prisma: Reader, serial: string): Promise<boolean> {
  const [course, event, external] = await Promise.all([
    prisma.certificate.count({ where: { serial } }),
    prisma.eventCertificate.count({ where: { serial } }),
    prisma.externalCertificate.count({ where: { code: serial } }),
  ]);
  return course + event + external > 0;
}

/** A serial from `draw` that no certificate uses yet (a collision needs 40 random bits to repeat, so this rarely loops). */
export async function freeSerial(prisma: Reader, draw: () => string, attempts = 5): Promise<string> {
  for (let i = 0; i < attempts; i++) {
    const s = draw();
    if (!(await serialInUse(prisma, s))) return s;
  }
  throw new Error('Could not find a free certificate serial');
}
