import type { ProgressionSettings } from '../domain/types';

// What the progression service needs from storage (docs/modules/progression.md §2 and §4).

export interface SettingsStore {
  /** The only row, or null with an empty table (the same as a row without manualDeloadFrom). */
  get(): Promise<ProgressionSettings | null>;
  /**
   * RN-PRG-22: one rw transaction. `decide` receives the row and returns what to write (null
   * writes nothing) and the result, so two tabs never interleave the read and the write.
   */
  update<T>(
    decide: (row: ProgressionSettings | null) => { write: ProgressionSettings | null; result: T },
  ): Promise<T>;
}
