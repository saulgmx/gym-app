import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  restSignal,
  restTimer,
  type RestAdjustment,
  type RestSignal,
  type RestState,
  type WorkoutView,
} from '@/modules/training';
import type { Clock, Instant } from '@/shared/kernel';
import { useDocumentVisible } from '../../hooks/useDocumentVisible';
import { useSessionStore } from './session-store';

// The rest of the session in progress, read every 250 ms (spec 009 plan §6.2, T11). Only RestSlot
// uses it. The tick keeps the same object while nothing changed, so React does not redraw (AC-34).
// restSignal says when to sound and announce; onSignal gets it and RestSlot plays the tone and
// writes the text. byTime is true only on a tick: a new view, a control (the adjustment) or coming
// back to the foreground read at once with byTime = false (AC-19, AC-26, AC-27). Every read runs in
// render (an initializer, a render-time update or a state updater), so a broken view reaches the
// session's error boundary instead of being lost in the interval (spec §6.4).

interface Reading {
  view: WorkoutView;
  adjustment: RestAdjustment | null;
  visible: boolean;
  rest: RestState | null;
  byTime: boolean;
}

const TICK_MS = 250;

function sameRest(a: RestState | null, b: RestState | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.setId === b.setId &&
    a.phase === b.phase &&
    a.remainingSeconds === b.remainingSeconds &&
    a.range[0] === b.range[0] &&
    a.range[1] === b.range[1]
  );
}

/** Keeps the previous object when the fields did not change (AC-34). */
const keep = (previous: RestState | null, next: RestState | null) =>
  sameRest(previous, next) ? previous : next;

function readNow(
  view: WorkoutView,
  adjustment: RestAdjustment | null,
  visible: boolean,
  now: Instant,
  previous: RestState | null,
): Reading {
  const rest = keep(previous, restTimer(view, now, adjustment));
  return { view, adjustment, visible, rest, byTime: false };
}

export function useRestTimer(
  view: WorkoutView,
  clock: Clock,
  onSignal: (signal: RestSignal) => void,
): RestState | null {
  const adjustment = useSessionStore((state) => state.restAdjustment);
  const visible = useDocumentVisible();
  const [reading, setReading] = useState(() =>
    readNow(view, adjustment, visible, clock.now(), null),
  );

  // A new view, a control or a change of visibility reads at once, during render, as React
  // recommends for a prop change (like Elapsed), never with byTime.
  if (reading.view !== view || reading.adjustment !== adjustment || reading.visible !== visible) {
    setReading(readNow(view, adjustment, visible, clock.now(), reading.rest));
  }

  // RN-TRN-35: compare each new reading with the one before; on mount prev is null (no tones).
  const previous = useRef<RestState | null>(null);
  const report = useEffectEvent(onSignal);
  useEffect(() => {
    const signal = restSignal(previous.current, reading.rest, reading.byTime);
    previous.current = reading.rest;
    if (signal.tones > 0 || signal.announce !== null) report(signal);
  }, [reading]);

  // The tick runs only while there is a rest and the page is visible. The read happens in the
  // updater, so an error thrown by restTimer surfaces in render.
  const running = reading.rest !== null && visible;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const now = clock.now();
      setReading((current) => {
        const rest = keep(current.rest, restTimer(current.view, now, current.adjustment));
        return rest === current.rest ? current : { ...current, rest, byTime: true };
      });
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [running, clock]);

  return reading.rest;
}
