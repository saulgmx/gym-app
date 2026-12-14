import * as z from 'zod/mini';
import { localDateSchema } from '@/shared/kernel';

// Shape of a progression backup (RN-PRG-24 (l), ADR-0012): the row as stored, or null.

// No eval under the CSP (architecture §7.10); set before the object schemas are built.
z.config({ jitless: true });

const settings = z.strictObject({
  id: z.literal('singleton'),
  manualDeloadFrom: z.exactOptional(localDateSchema),
});

export const progressionBackupSchema = z.strictObject({ settings: z.nullable(settings) });
