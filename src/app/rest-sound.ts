// The rest tone (RN-TRN-35, spec 009 plan §6.4): a short sine generated with Web Audio, no audio
// files. iOS only lets a context start inside a tap, so the session calls unlock() on every tap
// (onClickCapture) and the context is created on the first one, not on load. Everything fails
// silently: without the API, suspended or in silent mode, the visual change and the announcement
// remain (AC-16, AC-38).

export interface RestSound {
  /** Creates or resumes the AudioContext; call it only inside a tap. */
  unlock(): void;
  /** Silent unless the context is 'running'. */
  play(tones: 1 | 2): void;
}

const FREQUENCY = 880; // Hz
const GAIN = 0.3;
const TONE = 0.15; // s
const RAMP = 0.01; // s, at both ends, so the tone does not click
const GAP = 0.1; // s between the two tones of play(2)

export function createRestSound(): RestSound {
  let context: AudioContext | null = null;

  const tone = (audio: AudioContext, start: number) => {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = FREQUENCY;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(GAIN, start + RAMP);
    gain.gain.setValueAtTime(GAIN, start + TONE - RAMP);
    gain.gain.linearRampToValueAtTime(0, start + TONE);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + TONE);
  };

  return {
    unlock() {
      try {
        // Unprefixed only (iOS 18+). Read here, so a missing API is just silence.
        const AudioContextClass = globalThis.AudioContext as typeof AudioContext | undefined;
        if (!AudioContextClass) return;
        context ??= new AudioContextClass();
        if (context.state !== 'running') void context.resume().catch(() => undefined);
      } catch {
        // No sound; the card and the status region still change (AC-38).
      }
    },
    play(tones) {
      try {
        if (context?.state !== 'running') return;
        const now = context.currentTime;
        for (let i = 0; i < tones; i++) tone(context, now + i * (TONE + GAP));
      } catch {
        // AC-16: no sound, nothing else changes.
      }
    },
  };
}
