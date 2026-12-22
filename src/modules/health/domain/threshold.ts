import { err, ok, type Result } from '@/shared/kernel';
import { PAIN_THRESHOLDS, type HealthError, type PainThreshold } from './types';

// Configurable pain threshold (RN-HLT-23, spec 014). It can only be stricter than the usual 3 (P-1).

/** Without a saved value (contract §2). */
export const DEFAULT_PAIN_THRESHOLD: PainThreshold = 3;

export function checkPainThreshold(value: number): Result<PainThreshold, HealthError> {
  const threshold = PAIN_THRESHOLDS.find((t) => t === value);
  return threshold === undefined
    ? err({
        code: 'health/invalid-threshold',
        message: `The pain threshold must be 1, 2 or 3, not ${String(value)} (RN-HLT-23)`,
      })
    : ok(threshold);
}
