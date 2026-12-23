import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LocalDate } from '@/shared/kernel';
import type { AppServices } from '../context';
import { GENERIC_ERROR_MESSAGE } from '../errors/messages';
import type { DeliveryOutcome } from '../pages/settings/deliver';
import { closeTestDatabases, lastTestDatabase, renderRoute, tapToNavigate } from './test-app';
import { dump } from './test-backup';
import { closeSession, setup } from './test-sessions';

// Spec 014 §4.3, §4.4 and §6 (T20): "Último respaldo" and "Borrar datos" in Ajustes, with the real
// modules. Today is Tuesday 22-dic-2026; the program started on 16-nov. What wiping writes is
// covered in wipe.test.ts and data-service.test.ts.

const deliverFile = vi.hoisted(() =>
  vi.fn<(file: File) => Promise<DeliveryOutcome>>(() => Promise.resolve('shared')),
);
vi.mock('../pages/settings/deliver', () => ({ deliverFile }));

const NOW = '2026-12-22T09:00:00-06:00';
const date = (s: string) => s as LocalDate;

const NEVER = 'Último respaldo: ninguno en este teléfono.';
const TODAY = 'Último respaldo: 22 dic 2026 (hoy)';
const IN_PROGRESS = 'Tienes una sesión en curso. Termínala o descártala antes de borrar los datos.';
const WIPED = 'Datos borrados. El plan empieza de nuevo esta semana.';

beforeEach(() => {
  deliverFile.mockReset();
  deliverFile.mockResolvedValue('shared');
});

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

/** A phone on 22-dic with `sessions` closed sessions (16-nov complete, 18-nov with 5 sets). */
async function phone({ sessions = 2, backupOn }: { sessions?: 0 | 1 | 2; backupOn?: string } = {}) {
  const env = await setup(NOW);
  if (sessions > 0) await closeSession(env, { on: '2026-11-16', allSets: true });
  if (sessions > 1) await closeSession(env, { on: '2026-11-18', sets: 5 });
  if (backupOn) {
    env.time.set(`${backupOn}T21:00:00-06:00`);
    await env.services.data.recordExport((await env.services.data.exportAll()).exportedAt);
  }
  env.time.set(NOW);
  return env.services;
}

async function open(app: AppServices) {
  await renderRoute('/ajustes', app);
  await screen.findByRole('button', { name: 'Borrar todos los datos' });
  return userEvent.setup();
}

type User = ReturnType<typeof userEvent.setup>;
const tap = (user: User, element: HTMLElement) => act(() => user.click(element));

const region = (name: string) => within(screen.getByRole('region', { name }));
const wipeButton = () => screen.getByRole('button', { name: 'Borrar todos los datos' });
const downloadButton = () =>
  region('Respaldo').getByRole('button', { name: /^(Descargar|Preparando) respaldo…?$/ });
const wipeDialog = () => screen.queryByRole('dialog', { name: '¿Borrar todos los datos?' });

async function openDialog(user: User) {
  await tap(user, wipeButton());
  return within(await screen.findByRole('dialog', { name: '¿Borrar todos los datos?' }));
}

async function startSession(app: AppServices) {
  const started = await app.training.startWorkout(date('2026-12-22'));
  if (!started.ok) throw new Error(started.error.code);
}

/** Taps a download button and waits until it was handed over and the button is back. */
async function download(user: User, button = downloadButton()) {
  await tap(user, button);
  await waitFor(() => {
    expect(deliverFile).toHaveBeenCalledTimes(1);
  });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
}

describe('Último respaldo (RF-42)', () => {
  it('design-ajustes §1: la línea va entre el texto y "Descargar respaldo"', async () => {
    await open(await phone({ backupOn: '2026-11-20' }));
    const line = await screen.findByText('Último respaldo: 20 nov 2026 (hace 32 días)');
    expect(line.compareDocumentPosition(downloadButton())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(line.previousElementSibling).toHaveTextContent(/^Tus datos solo están/);
  });

  it.each(['shared', 'downloaded'] as const)(
    'AC-19: un respaldo entregado (%s) cambia la línea a hoy',
    async (outcome) => {
      deliverFile.mockResolvedValue(outcome);
      const app = await phone();
      const user = await open(app);
      expect(await screen.findByText(NEVER)).toBeInTheDocument();

      await download(user);

      expect(await screen.findByText(TODAY)).toBeInTheDocument();
      expect((await app.data.getBackupStatus(date('2026-12-22'))).lastExportAt).toBe(NOW);
    },
  );

  it('AC-20: cancelar la hoja de compartir no cuenta', async () => {
    deliverFile.mockResolvedValue('cancelled');
    const app = await phone();
    const record = vi.spyOn(app.data, 'recordExport');
    const user = await open(app);
    await download(user);
    expect(record).not.toHaveBeenCalled();
    expect(await screen.findByText(NEVER)).toBeInTheDocument();
  });

  it('AC-20: exportar el CSV no cuenta', async () => {
    const app = await phone();
    const record = vi.spyOn(app.data, 'recordExport');
    const user = await open(app);
    await download(user, screen.getByRole('button', { name: 'Exportar series (CSV)' }));
    expect(record).not.toHaveBeenCalled();
    expect(await screen.findByText(NEVER)).toBeInTheDocument();
  });

  it('data.md §6: si no se puede anotar la fecha, el respaldo ya está entregado: sin error, y se registra', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = await phone();
    const failure = new Error('disk failure');
    vi.spyOn(app.data, 'recordExport').mockRejectedValue(failure);
    const user = await open(app);
    await download(user);
    expect(log).toHaveBeenCalledWith(failure);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('AC-23: si la fecha no se puede leer, ni línea ni aviso; el respaldo y borrar funcionan', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = await phone();
    vi.spyOn(app.data, 'getBackupStatus').mockRejectedValue(new Error('read failure'));
    const user = await open(app);
    await download(user);
    expect(log).toHaveBeenCalled();
    expect(screen.queryByText(/Último respaldo/)).not.toBeInTheDocument();
    // Nor an empty line in its place.
    expect(downloadButton().parentElement?.previousElementSibling).toHaveTextContent(
      /^Tus datos solo están/,
    );

    const dialog = await openDialog(user);
    expect(dialog.queryByText(/respaldo en este teléfono|Último respaldo/)).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Borrar todo' })).toBeEnabled();
  });
});

describe('Borrar datos: el diálogo (RF-43)', () => {
  it('design-ajustes §1: la sección con su texto y su botón', async () => {
    await open(await phone());
    const section = region('Borrar datos');
    expect(
      section.getByText(
        'Borra tus sesiones, tu registro de dolor y tus ajustes de este teléfono. La app queda como recién instalada.',
      ),
    ).toBeInTheDocument();
    expect(section.getAllByRole('button')).toEqual([wipeButton()]);
  });

  it('AC-24: las cifras, el último respaldo, "No se puede deshacer." y el foco en "Cancelar"', async () => {
    const user = await open(await phone({ backupOn: '2026-11-17' }));
    const dialog = await openDialog(user);

    expect(
      dialog.getByText(
        /^Se borran 2 sesiones con \d+ series, tu registro de dolor y tus ajustes\. El plan empieza de nuevo esta semana\.$/,
      ),
    ).toBeInTheDocument();
    expect(
      dialog.getByText(
        'Último respaldo: 17 nov 2026 (hace 35 días). Lo que hiciste después no está en él.',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByText('No se puede deshacer.')).toBeInTheDocument();
    expect(dialog.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Descargar respaldo antes',
      'Cancelar',
      'Borrar todo',
    ]);
    expect(dialog.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    expect(wipeDialog()).toHaveAccessibleDescription(/^Se borran .* No se puede deshacer\.$/);
  });

  it('spec §7: sin sesiones ni respaldo, los textos de cada caso', async () => {
    const user = await open(await phone({ sessions: 0 }));
    const dialog = await openDialog(user);
    expect(
      dialog.getByText(/^No tienes sesiones guardadas\. Se borran tus ajustes\./),
    ).toBeVisible();
    expect(dialog.getByText('No has hecho un respaldo en este teléfono.')).toBeVisible();
  });

  it.each([
    ['Cancelar', (user: User) => tap(user, screen.getByRole('button', { name: 'Cancelar' }))],
    [
      'tocar fuera',
      () => {
        const dialog = screen.getByRole('dialog');
        fireEvent.pointerDown(dialog);
        fireEvent.click(dialog);
        return Promise.resolve();
      },
    ],
    [
      'Escape',
      () => {
        // The browser turns Escape into `cancel`; jsdom does not.
        fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
        return Promise.resolve();
      },
    ],
  ])('AC-25: %s no borra nada y el foco vuelve al botón', async (_, close) => {
    const app = await phone();
    const wipe = vi.spyOn(app.data, 'wipeAll');
    const user = await open(app);
    // Not user.click, which focuses the button: WebKit does not, and then Dialog has nothing to
    // give the focus back to (guía §4).
    act(() => {
      wipeButton().click();
    });
    await screen.findByRole('dialog');

    await close(user);

    await waitFor(() => {
      expect(wipeDialog()).not.toBeInTheDocument();
    });
    expect(wipe).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(wipeButton()).toHaveFocus();
    });
    expect(wipeButton()).toBeEnabled();
    expect(downloadButton()).toBeEnabled();
  });

  it('AC-28: con una sesión en curso el diálogo no se abre y se explica por qué', async () => {
    const app = await phone();
    await startSession(app);
    const user = await open(app);

    await tap(user, wipeButton());

    expect(await region('Borrar datos').findByRole('alert')).toHaveTextContent(IN_PROGRESS);
    expect(wipeDialog()).not.toBeInTheDocument();
    expect(wipeButton()).toBeEnabled();
  });

  it('si las cifras no se pueden leer, el texto genérico y sin diálogo', async () => {
    const app = await phone();
    vi.spyOn(app.data, 'prepareWipe').mockRejectedValue(new Error('read failure'));
    const user = await open(app);
    await tap(user, wipeButton());
    expect(await region('Borrar datos').findByRole('alert')).toHaveTextContent(
      GENERIC_ERROR_MESSAGE,
    );
    expect(wipeDialog()).not.toBeInTheDocument();
  });
});

describe('Borrar datos: descargar antes (AC-30)', () => {
  it('entrega el respaldo, el diálogo sigue abierto y su línea se actualiza', async () => {
    const app = await phone();
    const user = await open(app);
    const dialog = await openDialog(user);

    await download(user, dialog.getByRole('button', { name: 'Descargar respaldo antes' }));

    expect(deliverFile.mock.calls[0]?.[0].name).toBe('gym-respaldo-2026-12-22.json');
    expect(await dialog.findByText(`${TODAY}.`)).toBeInTheDocument();
    expect(wipeDialog()).toBeInTheDocument();
    await waitFor(() => {
      expect(dialog.getByRole('button', { name: 'Descargar respaldo antes' })).toHaveFocus();
    });
  });

  it('mientras se prepara, todo está desactivado y nada cierra el diálogo', async () => {
    let finish!: (outcome: DeliveryOutcome) => void;
    deliverFile.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const user = await open(await phone());
    const dialog = await openDialog(user);
    await tap(user, dialog.getByRole('button', { name: 'Descargar respaldo antes' }));
    await waitFor(() => {
      expect(deliverFile).toHaveBeenCalledTimes(1);
    });

    expect(dialog.getByRole('button', { name: 'Preparando respaldo…' })).toBeDisabled();
    for (const button of dialog.getAllByRole('button')) expect(button).toBeDisabled();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(wipeDialog()).toBeInTheDocument();

    act(() => {
      finish('cancelled');
    });
    await waitFor(() => {
      expect(dialog.getByRole('button', { name: 'Borrar todo' })).toBeEnabled();
    });
  });

  it('si falla, el texto genérico sale dentro del diálogo, que sigue abierto', async () => {
    const app = await phone();
    vi.spyOn(app.data, 'exportAll').mockRejectedValueOnce(new Error('disk failure'));
    const user = await open(app);
    const dialog = await openDialog(user);
    await tap(user, dialog.getByRole('button', { name: 'Descargar respaldo antes' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(GENERIC_ERROR_MESSAGE);

    // Trying again clears it.
    await download(user, dialog.getByRole('button', { name: 'Descargar respaldo antes' }));
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Borrar datos: confirmar', () => {
  it('AC-26: borra, lo dice en la sección y "Hoy" muestra "Semana 1 de 15" sin recargar', async () => {
    const app = await phone({ backupOn: '2026-11-20' });
    await app.progression.moveStep('machine', 'up');
    const user = await open(app);
    const dialog = await openDialog(user);

    await tap(user, dialog.getByRole('button', { name: 'Borrar todo' }));

    await waitFor(() => {
      expect(region('Borrar datos').getByRole('status')).toHaveTextContent(WIPED);
    });
    expect(wipeDialog()).not.toBeInTheDocument();
    await waitFor(() => {
      expect(wipeButton()).toHaveFocus();
    });
    expect(await screen.findByText(NEVER)).toBeInTheDocument();
    expect(await screen.findByText(/Máquina 5$/)).toBeInTheDocument();
    expect(await app.training.listWorkoutHistory()).toEqual([]);

    await tapToNavigate(user, screen.getByRole('link', { name: 'Hoy' }));
    expect(await screen.findByText('Semana 1 de 15')).toBeInTheDocument();
  });

  it('"Borrando…": todo desactivado y nada cierra el diálogo', async () => {
    const app = await phone();
    let finish!: () => void;
    vi.spyOn(app.data, 'wipeAll').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => {
            resolve({ ok: true, value: undefined });
          };
        }),
    );
    const user = await open(app);
    const dialog = await openDialog(user);
    await tap(user, dialog.getByRole('button', { name: 'Borrar todo' }));

    expect(dialog.getByRole('button', { name: 'Borrando…' })).toBeDisabled();
    for (const button of dialog.getAllByRole('button')) expect(button).toBeDisabled();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(wipeDialog()).toBeInTheDocument();
    act(() => {
      finish();
    });
    await waitFor(() => {
      expect(wipeDialog()).not.toBeInTheDocument();
    });
  });

  it('AC-27: si la escritura falla, no cambia nada y sale el texto genérico en la sección', async () => {
    const app = await phone();
    const db = lastTestDatabase();
    const before = await dump(db);
    // Fails half way: plan and training are already written.
    db.table('painEntries').hook('deleting', () => {
      throw new Error('disk failure');
    });
    const user = await open(app);
    const dialog = await openDialog(user);
    await tap(user, dialog.getByRole('button', { name: 'Borrar todo' }));

    expect(await region('Borrar datos').findByRole('alert')).toHaveTextContent(
      GENERIC_ERROR_MESSAGE,
    );
    expect(wipeDialog()).not.toBeInTheDocument();
    expect(region('Borrar datos').getByRole('status')).toBeEmptyDOMElement();
    expect(await dump(db)).toStrictEqual(before);
  });

  it('AC-29: una sesión empezada con el diálogo abierto: no se borra nada y se explica', async () => {
    const app = await phone();
    const user = await open(app);
    const dialog = await openDialog(user);
    await startSession(app);
    const before = await dump(lastTestDatabase());

    await tap(user, dialog.getByRole('button', { name: 'Borrar todo' }));

    expect(await region('Borrar datos').findByRole('alert')).toHaveTextContent(IN_PROGRESS);
    expect(wipeDialog()).not.toBeInTheDocument();
    expect(await dump(lastTestDatabase())).toStrictEqual(before);
  });
});

describe('Una cosa a la vez (spec 014 §6)', () => {
  it('mientras se descarga, "Borrar todos los datos" está desactivado', async () => {
    let finish!: (outcome: DeliveryOutcome) => void;
    deliverFile.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const user = await open(await phone());
    await tap(user, downloadButton());
    expect(wipeButton()).toBeDisabled();
    await waitFor(() => {
      expect(deliverFile).toHaveBeenCalledTimes(1);
    });
    expect(wipeButton()).toBeDisabled();
    act(() => {
      finish('cancelled');
    });
    await waitFor(() => {
      expect(wipeButton()).toBeEnabled();
    });
  });

  it('con el diálogo de borrar abierto, los botones de respaldo están desactivados', async () => {
    const user = await open(await phone());
    await openDialog(user);
    for (const button of region('Respaldo').getAllByRole('button')) expect(button).toBeDisabled();
  });

  it('un solo mensaje: el de una sección se quita al usar la otra', async () => {
    const app = await phone();
    vi.spyOn(app.data, 'exportSeriesCsv').mockRejectedValueOnce(new Error('disk failure'));
    const user = await open(app);
    await tap(user, screen.getByRole('button', { name: 'Exportar series (CSV)' }));
    await region('Respaldo').findByRole('alert');

    const dialog = await openDialog(user);
    expect(region('Respaldo').queryByRole('alert')).not.toBeInTheDocument();
    await tap(user, dialog.getByRole('button', { name: 'Borrar todo' }));
    await waitFor(() => {
      expect(region('Borrar datos').getByRole('status')).toHaveTextContent(WIPED);
    });

    await download(user);
    expect(region('Borrar datos').getByRole('status')).toBeEmptyDOMElement();
  });
});
