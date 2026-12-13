import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRestSound } from '../rest-sound';

// The rest tone (RN-TRN-35, spec 009 plan §6.4, T7): Web Audio, no audio files. The context is
// created on the first unlock() (inside a tap, as iOS requires), not when the service is created.
// It plays only while the context is 'running' and fails silently otherwise (AC-16, AC-38).

interface Scheduled {
  method: string;
  value: number;
  time: number;
}

class FakeParam {
  value = 0;
  readonly calls: Scheduled[] = [];
  setValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'set', value, time });
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.calls.push({ method: 'ramp', value, time });
  }
}

class FakeGain {
  readonly gain = new FakeParam();
  target: unknown = null;
  connect(target: unknown) {
    this.target = target;
  }
}

class FakeOscillator {
  type = 'sine';
  readonly frequency = new FakeParam();
  target: unknown = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  connect(target: unknown) {
    this.target = target;
  }
  start(time: number) {
    this.startedAt = time;
  }
  stop(time: number) {
    this.stoppedAt = time;
  }
}

class FakeAudioContext {
  static created: FakeAudioContext[] = [];
  static initialState: AudioContextState = 'running';
  static resumeWorks = true;

  state: AudioContextState = FakeAudioContext.initialState;
  currentTime = 10;
  readonly destination = { kind: 'destination' };
  readonly oscillators: FakeOscillator[] = [];
  readonly gains: FakeGain[] = [];
  resumes = 0;
  // A plain method, not vi.fn: a mock attaches its own handler to the promise it returns, which
  // would hide an unhandled rejection.
  resume() {
    this.resumes++;
    if (!FakeAudioContext.resumeWorks) return Promise.reject(new Error('not allowed'));
    this.state = 'running';
    return Promise.resolve();
  }

  constructor() {
    FakeAudioContext.created.push(this);
  }
  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
}

function installAudio() {
  FakeAudioContext.created = [];
  FakeAudioContext.initialState = 'running';
  FakeAudioContext.resumeWorks = true;
  vi.stubGlobal('AudioContext', FakeAudioContext);
}

const context = () => {
  const created = FakeAudioContext.created[0];
  if (!created) throw new Error('no AudioContext was created');
  return created;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

// Node's process, untyped in the app's tsconfig (DOM only): enough to watch unhandled rejections.
interface NodeProcess {
  on(event: 'unhandledRejection', listener: (reason: unknown) => void): void;
  off(event: 'unhandledRejection', listener: (reason: unknown) => void): void;
}
const nodeProcess = (globalThis as unknown as { process: NodeProcess }).process;

describe('createRestSound: activación (RN-TRN-35)', () => {
  it('RN-TRN-35: crear el servicio no crea el AudioContext', () => {
    installAudio();
    createRestSound();
    expect(FakeAudioContext.created).toHaveLength(0);
  });

  it('RN-TRN-35: el primer unlock() crea el AudioContext y los siguientes lo reutilizan', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    sound.unlock();
    expect(FakeAudioContext.created).toHaveLength(1);
  });

  it('RN-TRN-35: unlock() reanuda un contexto suspendido', () => {
    installAudio();
    FakeAudioContext.initialState = 'suspended';
    const sound = createRestSound();
    sound.unlock();
    expect(context().resumes).toBe(1);
  });

  it('RN-TRN-35: tras una recarga, el siguiente toque reanuda el contexto suspendido', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    context().state = 'suspended';
    sound.unlock();
    expect(context().resumes).toBe(1);
  });

  it('RN-TRN-35: unlock() no reanuda un contexto que ya está running', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    sound.unlock();
    expect(context().resumes).toBe(0);
  });

  it('AC-16: si resume() rechaza, no hay errores sin capturar ni suena', async () => {
    installAudio();
    FakeAudioContext.initialState = 'suspended';
    FakeAudioContext.resumeWorks = false;
    const unhandled = vi.fn();
    nodeProcess.on('unhandledRejection', unhandled);
    try {
      const sound = createRestSound();
      sound.unlock();
      // A macrotask: Node reports unhandled rejections once the microtasks drain.
      await new Promise((resolve) => setTimeout(resolve, 0));
      sound.play(1);
      expect(context().oscillators).toHaveLength(0);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      nodeProcess.off('unhandledRejection', unhandled);
    }
  });
});

describe('createRestSound: tonos (RN-TRN-35)', () => {
  it('RN-TRN-35: play(1) programa un seno de 880 Hz de 150 ms, desde currentTime', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    sound.play(1);

    const [tone] = context().oscillators;
    expect(context().oscillators).toHaveLength(1);
    expect(tone?.type).toBe('sine');
    expect(tone?.frequency.value).toBe(880);
    expect(tone?.startedAt).toBeCloseTo(10);
    expect(tone?.stoppedAt).toBeCloseTo(10.15);
  });

  it('RN-TRN-35: el tono pasa por una ganancia de 0.3 con rampas de 10 ms, sin "clic"', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    sound.play(1);

    const [tone] = context().oscillators;
    const [gain] = context().gains;
    expect(tone?.target).toBe(gain);
    expect(gain?.target).toBe(context().destination);
    const calls = gain?.gain.calls ?? [];
    expect(calls[0]).toEqual({ method: 'set', value: 0, time: 10 });
    expect(calls[1]?.method).toBe('ramp');
    expect(calls[1]?.value).toBe(0.3);
    expect(calls[1]?.time).toBeCloseTo(10.01);
    expect(calls.at(-1)?.method).toBe('ramp');
    expect(calls.at(-1)?.value).toBe(0);
    expect(calls.at(-1)?.time).toBeCloseTo(10.15);
    expect(calls.at(-2)?.value).toBe(0.3);
    expect(calls.at(-2)?.time).toBeCloseTo(10.14);
  });

  it('RN-TRN-35: play(2) programa dos tonos, el segundo 250 ms después del primero', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    sound.play(2);

    const [first, second] = context().oscillators;
    expect(context().oscillators).toHaveLength(2);
    expect(first?.startedAt).toBeCloseTo(10);
    expect(second?.startedAt).toBeCloseTo(10.25);
    expect(second?.stoppedAt).toBeCloseTo(10.4);
    expect(second?.frequency.value).toBe(880);
    expect(context().gains).toHaveLength(2);
  });

  it('RN-TRN-35: programa con el currentTime del momento de sonar', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    context().currentTime = 42;
    sound.play(1);
    expect(context().oscillators[0]?.startedAt).toBeCloseTo(42);
  });
});

describe('createRestSound: falla en silencio (AC-16, AC-38)', () => {
  it('AC-16: sin unlock() previo no suena ni lanza', () => {
    installAudio();
    const sound = createRestSound();
    expect(() => {
      sound.play(1);
    }).not.toThrow();
    expect(FakeAudioContext.created).toHaveLength(0);
  });

  it('AC-16: con el contexto suspendido no suena', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    context().state = 'suspended';
    sound.play(2);
    expect(context().oscillators).toHaveLength(0);
  });

  it('AC-38: sin la API de Web Audio, unlock() y play() no hacen nada ni lanzan', () => {
    vi.stubGlobal('AudioContext', undefined);
    const sound = createRestSound();
    expect(() => {
      sound.unlock();
      sound.play(1);
    }).not.toThrow();
  });

  it('AC-38: si el constructor lanza, unlock() y play() no lanzan', () => {
    // A constructor that throws, as in a browser that blocks audio.
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => {
        throw new Error('blocked');
      }),
    );
    const sound = createRestSound();
    expect(() => {
      sound.unlock();
      sound.play(1);
    }).not.toThrow();
  });

  it('AC-38: si programar el tono lanza, play() no lanza', () => {
    installAudio();
    const sound = createRestSound();
    sound.unlock();
    context().createOscillator = () => {
      throw new Error('broken');
    };
    expect(() => {
      sound.play(1);
    }).not.toThrow();
  });
});
