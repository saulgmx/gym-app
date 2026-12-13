import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppContext, type AppServices } from '../context';
import { useDocumentVisible } from '../hooks/useDocumentVisible';
import { useScreenWakeWhile } from '../hooks/useScreenWakeWhile';
import { screenWakeOf, type ScreenWake } from '../wake-lock';
import {
  closeTestDatabases,
  createTestServices,
  fakeScreenWake,
  type FakeScreenWake,
} from './test-app';

// The screen stays on during a rest (spec 009 §6.3, plan §6.5, T8): the lock is requested while
// the rest is on and the page is visible, and released when either ends or the component unmounts
// (AC-35 to AC-37). A refusal, a missing API and a late grant fail silently (AC-38).

let visibility: DocumentVisibilityState = 'visible';

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

// Node's process, untyped in the app's tsconfig (DOM only): enough to watch unhandled rejections.
interface NodeProcess {
  on(event: 'unhandledRejection', listener: (reason: unknown) => void): void;
  off(event: 'unhandledRejection', listener: (reason: unknown) => void): void;
}
const nodeProcess = (globalThis as unknown as { process: NodeProcess }).process;
const unhandled = vi.fn();

beforeEach(() => {
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  unhandled.mockClear();
  nodeProcess.on('unhandledRejection', unhandled);
});

afterEach(async () => {
  nodeProcess.off('unhandledRejection', unhandled);
  vi.restoreAllMocks();
  await closeTestDatabases();
});

/** Lets granted requests and their handlers run; a macrotask, so unhandled rejections show. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

function renderWake(screenWake: ScreenWake | null, active = true) {
  const services: AppServices = createTestServices({ screenWake });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppContext value={services}>{children}</AppContext>
  );
  return renderHook(
    ({ on }: { on: boolean }) => {
      useScreenWakeWhile(on);
    },
    { wrapper, initialProps: { on: active } },
  );
}

describe('useScreenWakeWhile (AC-35 a AC-37)', () => {
  it('AC-35: con el descanso en curso y la página visible pide el Wake Lock', async () => {
    const wake = fakeScreenWake();
    renderWake(wake);
    await settle();
    expect(wake.requests).toBe(1);
    expect(wake.held()).toBe(1);
  });

  it('AC-39: sin descanso no lo pide', async () => {
    const wake = fakeScreenWake();
    renderWake(wake, false);
    await settle();
    expect(wake.requests).toBe(0);
  });

  it('AC-35: con la página oculta no lo pide', async () => {
    visibility = 'hidden';
    const wake = fakeScreenWake();
    renderWake(wake);
    await settle();
    expect(wake.requests).toBe(0);
  });

  it('AC-36: al terminar el descanso lo suelta', async () => {
    const wake = fakeScreenWake();
    const { rerender } = renderWake(wake);
    await settle();
    rerender({ on: false });
    await settle();
    expect(wake.releases).toBe(1);
    expect(wake.held()).toBe(0);
  });

  it('AC-36: al salir de la sesión (desmontar) lo suelta', async () => {
    const wake = fakeScreenWake();
    const { unmount } = renderWake(wake);
    await settle();
    unmount();
    await settle();
    expect(wake.held()).toBe(0);
  });

  it('el tic del descanso (mismo active) no vuelve a pedirlo', async () => {
    const wake = fakeScreenWake();
    const { rerender } = renderWake(wake);
    await settle();
    rerender({ on: true });
    rerender({ on: true });
    await settle();
    expect(wake.requests).toBe(1);
    expect(wake.releases).toBe(0);
  });

  it('AC-37: al volver a primer plano con el descanso en curso lo pide otra vez', async () => {
    const wake = fakeScreenWake();
    renderWake(wake);
    await settle();
    setVisibility('hidden');
    await settle();
    expect(wake.held()).toBe(0);
    setVisibility('visible');
    await settle();
    expect(wake.requests).toBe(2);
    expect(wake.held()).toBe(1);
  });

  it('AC-37: si el descanso terminó en segundo plano, al volver no lo pide', async () => {
    const wake = fakeScreenWake();
    const { rerender } = renderWake(wake);
    await settle();
    setVisibility('hidden');
    rerender({ on: false });
    setVisibility('visible');
    await settle();
    expect(wake.requests).toBe(1);
    expect(wake.held()).toBe(0);
  });

  it('carrera: si el permiso llega después de terminar, lo suelta en cuanto llega', async () => {
    const wake = fakeScreenWake({ grant: 'manual' });
    const { rerender } = renderWake(wake);
    await settle();
    rerender({ on: false });
    await settle();
    wake.grantPending();
    await settle();
    expect(wake.requests).toBe(1);
    expect(wake.releases).toBe(1);
    expect(wake.held()).toBe(0);
  });

  it('carrera: si el permiso llega después de desmontar, lo suelta en cuanto llega', async () => {
    const wake = fakeScreenWake({ grant: 'manual' });
    const { unmount } = renderWake(wake);
    await settle();
    unmount();
    wake.grantPending();
    await settle();
    expect(wake.held()).toBe(0);
  });
});

describe('useScreenWakeWhile falla en silencio (AC-38)', () => {
  it('AC-38: un rechazo no deja errores sin capturar', async () => {
    const wake = fakeScreenWake({ grant: 'reject' });
    const { rerender } = renderWake(wake);
    await settle();
    rerender({ on: false });
    await settle();
    expect(wake.requests).toBe(1);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('AC-38: sin la API (screenWake null) no pide nada ni lanza', async () => {
    const { rerender, unmount } = renderWake(null);
    await settle();
    rerender({ on: false });
    unmount();
    await settle();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('AC-38: si soltar el lock rechaza, no deja errores sin capturar', async () => {
    const wake: FakeScreenWake = fakeScreenWake();
    const request = wake.request.bind(wake);
    wake.request = async () => {
      await request();
      return { release: () => Promise.reject(new DOMException('gone', 'InvalidStateError')) };
    };
    const { rerender } = renderWake(wake);
    await settle();
    rerender({ on: false });
    await settle();
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe('useDocumentVisible', () => {
  it('sigue a visibilitychange', () => {
    const { result } = renderHook(() => useDocumentVisible());
    expect(result.current).toBe(true);
    setVisibility('hidden');
    expect(result.current).toBe(false);
    setVisibility('visible');
    expect(result.current).toBe(true);
  });

  it('empieza en false si la página está oculta', () => {
    visibility = 'hidden';
    const { result } = renderHook(() => useDocumentVisible());
    expect(result.current).toBe(false);
  });
});

describe('screenWakeOf (AC-38)', () => {
  it('AC-38: sin navigator.wakeLock es null', () => {
    expect(screenWakeOf({} as Navigator)).toBeNull();
  });

  it("AC-35: con navigator.wakeLock pide el lock 'screen'", async () => {
    const lock = { release: () => Promise.resolve() };
    const request = vi.fn(() => Promise.resolve(lock));
    const wake = screenWakeOf({ wakeLock: { request } } as unknown as Navigator);
    expect(await wake?.request()).toBe(lock);
    expect(request).toHaveBeenCalledWith('screen');
  });
});
