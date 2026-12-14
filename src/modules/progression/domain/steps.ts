import type { ProgressionSteps } from './types';

// Weight grid (RN-PRG-10, 11) and assistance/load ladder (RN-PRG-14). Skeleton: spec 010 T2.

export const DEFAULT_STEPS: ProgressionSteps = {
  incrementsKg: { barbell: 0, dumbbell: 0, machine: 0, cable: 0, bodyweight: 0 },
  assistanceStepKg: 0,
};

export type DecreaseCause = 'performance' | 'pain';

export function gridUp(_weightKg: number, _stepKg: number): number {
  throw new Error('not implemented');
}

export function gridDown(_weightKg: number, _stepKg: number, _cause: DecreaseCause): number {
  throw new Error('not implemented');
}

export function ladderUp(_weightKg: number, _steps: ProgressionSteps): number {
  throw new Error('not implemented');
}

export function ladderDown(_weightKg: number, _steps: ProgressionSteps, _count: 1 | 2): number {
  throw new Error('not implemented');
}
