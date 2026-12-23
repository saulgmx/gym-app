import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Instant, LocalDate } from '@/shared/kernel';
import type { AppServices } from '../context';
import type { DeliveryOutcome } from '../pages/settings/deliver';
import { closeTestDatabases, renderRoute, tapToNavigate } from './test-app';
import { closeSession, setup } from './test-sessions';

// The backup reminder of "Hoy" (spec 014 §4.3 and §6, RN-DAT-06, T22) with the real modules. Today
// is Tuesday 22-dic-2026, week 6 of the program: 22-nov was 30 days ago and 21-nov, 31.

vi.mock('../pages/settings/deliver', () => ({
  deliverFile: vi.fn<(file: File) => Promise<DeliveryOutcome>>(() => Promise.resolve('shared')),
}));

const NOW = '2026-12-22T09:00:00-06:00';
const OVERDUE =
  'Tu último respaldo es del 21 de noviembre. Descarga uno nuevo para no perder tus datos.';
const NEVER = 'Llevas más de 30 días entrenando y no has hecho un respaldo en este teléfono.';

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

async function openToday(app: AppServices) {
  await renderRoute('/', app);
  await screen.findByRole('region', { name: /Tu sesión de hoy|Sesión en curso/ });
}

const settingsLink = () => screen.queryByRole('link', { name: 'Ir a Ajustes' });
const notice = () => settingsLink()?.closest<HTMLElement>('[role="note"]') ?? null;

const phone = () => setup(NOW);
const recordBackup = (app: AppServices, day: string) =>
  app.data.recordExport(`${day}T21:00:00-06:00` as Instant);

describe('Recordatorio de respaldo en "Hoy" (RF-42)', () => {
  it('AC-16: a los 31 días del último respaldo, el aviso neutro con el enlace a Ajustes', async () => {
    const { services } = await phone();
    await recordBackup(services, '2026-11-21');
    await openToday(services);

    expect(notice()).toHaveTextContent(OVERDUE);
    expect(notice()).toHaveAttribute('data-tone', 'neutral');
    expect(settingsLink()).toHaveAttribute('href', '/ajustes');
    // It cannot be dismissed (design-ajustes §4).
    expect(within(screen.getByRole('note')).queryByRole('button')).not.toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Tu sesión de hoy' });
    expect(notice()?.compareDocumentPosition(card)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('AC-16: a los 30 días, sin aviso', async () => {
    const { services } = await phone();
    await recordBackup(services, '2026-11-22');
    await openToday(services);
    expect(notice()).toBeNull();
  });

  it.each([
    ['31 días', '2026-11-21', NEVER],
    ['30 días', '2026-11-22', null],
  ])('AC-17: sin respaldos y la primera sesión hace %s', async (_, on, text) => {
    const env = await phone();
    await closeSession(env, { on, plannedFor: '2026-11-20' });
    await openToday(env.services);
    if (text === null) expect(notice()).toBeNull();
    else expect(notice()).toHaveTextContent(text);
  });

  it('AC-18: sin respaldos ni sesiones, sin aviso', async () => {
    const { services } = await phone();
    await openToday(services);
    expect(notice()).toBeNull();
  });

  it('AC-19: "Ir a Ajustes", descargar y volver: el aviso ya no está', async () => {
    const { services, time } = await phone();
    await recordBackup(services, '2026-11-21');
    time.set(NOW);
    await openToday(services);
    const user = userEvent.setup();

    await tapToNavigate(user, screen.getByRole('link', { name: 'Ir a Ajustes' }));
    await act(async () => {
      await user.click(await screen.findByRole('button', { name: 'Descargar respaldo' }));
    });
    expect(await screen.findByText('Último respaldo: 22 dic 2026 (hoy)')).toBeInTheDocument();

    await tapToNavigate(user, screen.getByRole('link', { name: 'Hoy' }));
    await screen.findByRole('region', { name: 'Tu sesión de hoy' });
    expect(notice()).toBeNull();
  });

  it('AC-21: con dolor y descarga, en orden dolor, descarga y respaldo', async () => {
    const env = await phone();
    await closeSession(env, { on: '2026-11-16', level: 5 });
    await closeSession(env, { on: '2026-11-18', level: 5 });
    await openToday(env.services);

    const notes = screen.getAllByRole('note').map((n) => n.textContent);
    expect(notes).toHaveLength(3);
    expect(notes[0]).toMatch(/^Espalda baja por encima de 3\/10/);
    expect(notes[1]).toMatch(/Empezar descarga$/);
    expect(notes[2]).toMatch(/Ir a Ajustes$/);
  });

  it('AC-22: con una sesión en curso, sin recordatorio', async () => {
    const env = await phone();
    await recordBackup(env.services, '2026-11-21');
    env.time.set(NOW);
    const started = await env.services.training.startWorkout('2026-12-22' as LocalDate);
    if (!started.ok) throw new Error(started.error.code);
    await openToday(env.services);
    expect(screen.getByRole('region', { name: 'Sesión en curso' })).toBeInTheDocument();
    expect(notice()).toBeNull();
  });

  it('§6: "Hoy" espera a la fecha del respaldo, para que el aviso no mueva la tarjeta', async () => {
    const { services } = await phone();
    await recordBackup(services, '2026-11-21');
    const real = services.data.getBackupStatus.bind(services.data);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(services.data, 'getBackupStatus').mockImplementation(async (today) => {
      const status = await real(today);
      await gate;
      return status;
    });
    await renderRoute('/', services);
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.queryByRole('region', { name: 'Tu sesión de hoy' })).not.toBeInTheDocument();

    release();
    await screen.findByRole('region', { name: 'Tu sesión de hoy' });
    expect(notice()).toHaveTextContent(OVERDUE);
  });

  it('AC-23: si la fecha no se puede leer, "Hoy" funciona sin aviso y el error se registra', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { services } = await phone();
    const failure = new Error('read failure');
    vi.spyOn(services.data, 'getBackupStatus').mockRejectedValue(failure);
    await openToday(services);
    expect(screen.getByRole('button', { name: 'Empezar sesión' })).toBeEnabled();
    expect(notice()).toBeNull();
    await waitFor(() => {
      expect(log).toHaveBeenCalledWith(failure);
    });
  });
});
