import { useEffect, useRef, useState, type RefObject } from 'react';
import { RestTimer, type RestSignal, type WorkoutView } from '@/modules/training';
import type { ID } from '@/shared/kernel';
import { useApp } from '../../context';
import { useScreenWakeWhile } from '../../hooks/useScreenWakeWhile';
import { useSessionStore } from './session-store';
import { useRestTimer } from './useRestTimer';

// The rest in the session footer (spec 009 §6.1, plan §6.6, T12): the card while there is a rest,
// and a status region that is always mounted, so the announcements are heard even when the card
// goes away (RN-TRN-35). The only part of the page that redraws every second (AC-34). It plays the
// tones, keeps the screen on (AC-35 to AC-38) and keeps the focus when the card disappears.

const ANNOUNCEMENTS: Record<NonNullable<RestSignal['announce']>, string> = {
  ready: 'Ya puedes hacer la siguiente serie.',
  ended: 'Descanso terminado.',
};

export function RestSlot({
  view,
  navRef,
}: {
  view: WorkoutView;
  /** The footer navigation: its first link gets the focus when no set is pending (spec §6.1). */
  navRef: RefObject<HTMLElement | null>;
}) {
  const { clock, restSound } = useApp();
  const shiftRest = useSessionStore((state) => state.shiftRest);
  const skipRest = useSessionStore((state) => state.skipRest);
  const [announcement, setAnnouncement] = useState('');
  const rest = useRestTimer(view, clock, (signal) => {
    if (signal.tones !== 0) restSound.play(signal.tones);
    if (signal.announce) setAnnouncement(ANNOUNCEMENTS[signal.announce]);
  });

  // Plan §6.6: a new rest empties the region, so its announcement is always a change.
  const [lastSetId, setLastSetId] = useState<ID | null>(rest?.setId ?? null);
  if (rest && rest.setId !== lastSetId) {
    setLastSetId(rest.setId);
    setAnnouncement('');
  }

  useScreenWakeWhile(rest !== null);

  // Spec §6.1: if the card goes away with the focus inside, the focus goes to the first field of
  // the current set, or to the first footer link. Once the card is gone the focus is on body, so
  // whether it was inside is kept from focus and blur. A blur with a target means the focus moved
  // somewhere else; the removal of the card blurs without one.
  const focusInside = useRef(false);
  const showing = rest !== null;
  useEffect(() => {
    if (showing || !focusInside.current) return;
    focusInside.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    const target =
      document.querySelector<HTMLElement>('[data-current] input') ??
      navRef.current?.querySelector<HTMLElement>('a') ??
      null;
    target?.focus();
  }, [showing, navRef]);

  return (
    <>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
      {rest && (
        <div
          onFocus={() => {
            focusInside.current = true;
          }}
          onBlur={(event) => {
            if (event.relatedTarget) focusInside.current = false;
          }}
        >
          <RestTimer
            rest={rest}
            onShift={(seconds) => {
              shiftRest(rest.setId, seconds);
            }}
            onSkip={() => {
              skipRest(rest.setId);
            }}
          />
        </div>
      )}
    </>
  );
}
