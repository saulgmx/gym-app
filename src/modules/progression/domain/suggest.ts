import type { Suggestion, SuggestInput } from './types';

// RN-PRG-00 to 07 and 10 to 17, in order of precedence (contract §6). Skeleton: spec 010 T6.

export function suggest(input: SuggestInput): Suggestion {
  throw new Error(`not implemented: ${input.exercise.id}`);
}
