import { beforeEach, describe, expect, it } from 'vitest';
import type { ID } from '@/shared/kernel';
import { useSessionStore } from '../pages/session/session-store';

// The rest adjustments of the active session (RN-TRN-34, spec 009 plan §6.2, T6). A module store:
// it survives leaving the session and is lost on reload. It never clears itself: an adjustment of
// an old set is ignored by restOf, so a new setId just starts over from offset 0 without a skip.

const id = (s: string) => s as ID;
const adjustment = () => useSessionStore.getState().restAdjustment;
const { shiftRest, skipRest } = useSessionStore.getState();

beforeEach(() => {
  useSessionStore.setState({ restAdjustment: null });
});

describe('useSessionStore (RN-TRN-34)', () => {
  it('RN-TRN-34: empieza sin ajuste', () => {
    expect(adjustment()).toBeNull();
  });

  it('RN-TRN-34: AC-17, "+15 s" suma 15 s a la serie', () => {
    shiftRest(id('hack-1'), 15);
    expect(adjustment()).toEqual({ setId: id('hack-1'), offsetSeconds: 15, skipped: false });
  });

  it('RN-TRN-34: AC-18, "−15 s" resta 15 s a la serie', () => {
    shiftRest(id('hack-1'), -15);
    expect(adjustment()).toEqual({ setId: id('hack-1'), offsetSeconds: -15, skipped: false });
  });

  it('RN-TRN-34: varios ajustes de la misma serie se suman', () => {
    shiftRest(id('hack-1'), 15);
    shiftRest(id('hack-1'), 15);
    shiftRest(id('hack-1'), -15);
    shiftRest(id('hack-1'), 15);
    expect(adjustment()).toEqual({ setId: id('hack-1'), offsetSeconds: 30, skipped: false });
  });

  it('RN-TRN-34: AC-22, "Saltar" marca el descanso de la serie como saltado', () => {
    skipRest(id('hack-1'));
    expect(adjustment()).toEqual({ setId: id('hack-1'), offsetSeconds: 0, skipped: true });
  });

  it('RN-TRN-34: "Saltar" conserva el offset de la misma serie', () => {
    shiftRest(id('hack-1'), 15);
    skipRest(id('hack-1'));
    expect(adjustment()).toEqual({ setId: id('hack-1'), offsetSeconds: 15, skipped: true });
  });

  it('RN-TRN-34: AC-5, un ajuste de otra serie parte de offset 0', () => {
    shiftRest(id('hack-1'), 15);
    shiftRest(id('hack-1'), 15);
    shiftRest(id('patada-1'), -15);
    expect(adjustment()).toEqual({ setId: id('patada-1'), offsetSeconds: -15, skipped: false });
  });

  it('RN-TRN-34: AC-23, tras "Saltar", un ajuste de otra serie parte sin salto', () => {
    skipRest(id('hack-1'));
    shiftRest(id('hack-2'), 15);
    expect(adjustment()).toEqual({ setId: id('hack-2'), offsetSeconds: 15, skipped: false });
  });

  it('RN-TRN-34: "Saltar" otra serie parte de offset 0', () => {
    shiftRest(id('hack-1'), 15);
    skipRest(id('patada-1'));
    expect(adjustment()).toEqual({ setId: id('patada-1'), offsetSeconds: 0, skipped: true });
  });
});
