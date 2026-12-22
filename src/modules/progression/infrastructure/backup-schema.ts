import * as z from 'zod/mini';
import { localDateSchema } from '@/shared/kernel';
import { STEP_OPTIONS } from '../domain/types';

// Shape of a progression backup (RN-PRG-24 (l), ADR-0012): the row as stored, or null.

// No eval under the CSP (architecture §7.10); set before the object schemas are built.
z.config({ jitless: true });

const step = z.literal(STEP_OPTIONS); // RN-PRG-28

const steps = z.strictObject({
  incrementsKg: z.strictObject({
    barbell: step,
    dumbbell: step,
    machine: step,
    cable: step,
    bodyweight: step,
  }),
  assistanceStepKg: step,
});

const rowV1 = {
  id: z.literal('singleton'),
  manualDeloadFrom: z.exactOptional(localDateSchema),
};

/** Version 1 (spec 011): only the manual deload; `steps` is an unknown key. */
export const progressionBackupV1Schema = z.strictObject({
  settings: z.nullable(z.strictObject(rowV1)),
});

/** Version 2 (spec 014): the row may carry the steps. */
export const progressionBackupSchema = z.strictObject({
  settings: z.nullable(z.strictObject({ ...rowV1, steps: z.exactOptional(steps) })),
});
