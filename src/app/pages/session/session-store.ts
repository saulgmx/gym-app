import { create } from 'zustand';
import type { RestAdjustment } from '@/modules/training';
import type { ID } from '@/shared/kernel';

// Active session state (architecture §7.8, spec 009 plan §6.2): the rest adjustments (RN-TRN-34).
// A module store, so it survives going to "Hoy" or the close page and back (AC-11), and is lost on
// reload (AC-25). It never clears itself: restOf ignores the adjustment of another set, so an
// adjustment for a new setId starts over from offset 0 without a skip.

interface SessionState {
  restAdjustment: RestAdjustment | null;
  shiftRest: (setId: ID, seconds: 15 | -15) => void;
  skipRest: (setId: ID) => void;
}

const fresh = (setId: ID): RestAdjustment => ({ setId, offsetSeconds: 0, skipped: false });

const ownOrFresh = (current: RestAdjustment | null, setId: ID): RestAdjustment =>
  current?.setId === setId ? current : fresh(setId);

export const useSessionStore = create<SessionState>()((set) => ({
  restAdjustment: null,
  shiftRest: (setId, seconds) => {
    set(({ restAdjustment }) => {
      const own = ownOrFresh(restAdjustment, setId);
      return { restAdjustment: { ...own, offsetSeconds: own.offsetSeconds + seconds } };
    });
  },
  skipRest: (setId) => {
    set(({ restAdjustment }) => ({
      restAdjustment: { ...ownOrFresh(restAdjustment, setId), skipped: true },
    }));
  },
}));
