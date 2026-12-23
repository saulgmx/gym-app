import { Suspense, use, useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { useBackupStatus, type PendingImport } from '@/modules/data';
import { useApp } from '../../context';
import { describeImportError, GENERIC_ERROR_MESSAGE } from '../../errors/messages';
import { useToday } from '../../hooks/useToday';
import { deliverFile } from './deliver';
import { downloadBackup } from './download-backup';
import { formatLastBackup } from './format';
import { ImportDialog } from './ImportDialog';
import { SETTINGS_TEXTS } from './texts';
import type { Turn } from './turn';
import styles from './settings.module.css';

// "Respaldo" (spec 007 §6.1 to §6.3, plan §6.8). The text shows at once; the buttons wait for
// `ready` (decision 16 (a)).
export function BackupSection({ turn }: { turn: Turn }) {
  const titleId = useId();
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h2 id={titleId}>{SETTINGS_TEXTS.backup}</h2>
      <p className={styles.text}>{SETTINGS_TEXTS.backupText}</p>
      <Suspense fallback={null}>
        <BackupActions turn={turn} />
      </Suspense>
    </section>
  );
}

// One thing at a time: a download, a restore and the CSV never overlap (decision 17 (a), spec 008
// AC-5), nor with wiping (spec 014 §6, turn.ts).
type State =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'exporting' }
  | { kind: 'checking' }
  | { kind: 'pending'; pending: PendingImport }
  | { kind: 'restoring'; pending: PendingImport };

// One message at a time (§6.3): "Respaldo restaurado." is a status, the rest are alerts.
type Message = { role: 'status' | 'alert'; text: string } | null;

function BackupActions({ turn }: { turn: Turn }) {
  const { data, clock, ready } = useApp();
  use(ready);
  const backup = useBackupStatus(data, useToday(clock));
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [message, setMessage] = useState<Message>(null);
  const input = useRef<HTMLInputElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  // Bumped when the preview closes. The effect runs after Dialog gives the focus back to what
  // had it before, which may be the hidden input or nothing (decision 17 (f)).
  const [returnFocus, setReturnFocus] = useState(0);

  useEffect(() => {
    if (returnFocus > 0) restoreButton.current?.focus();
  }, [returnFocus]);

  function change(next: State) {
    setState(next);
    turn.setBusy(next.kind !== 'idle');
  }

  async function download() {
    setMessage(null);
    change({ kind: 'preparing' });
    try {
      // No message after the sheet closes or the download starts (AC-6, decision 16 (b)); the
      // line of the last backup changes by itself (spec 014 AC-19).
      await downloadBackup(data);
    } catch {
      // Caught here, so the global unhandledrejection notice does not repeat it (decision 16 (c)).
      setMessage({ role: 'alert', text: GENERIC_ERROR_MESSAGE });
    } finally {
      change({ kind: 'idle' });
    }
  }

  // Spec 008 plan §6.6: as download, with no success message (decision 9).
  async function exportCsv() {
    setMessage(null); // AC-7
    change({ kind: 'exporting' });
    try {
      const { filename, blob } = await data.exportSeriesCsv();
      await deliverFile(new File([blob], filename, { type: 'text/csv' }));
    } catch {
      setMessage({ role: 'alert', text: GENERIC_ERROR_MESSAGE }); // AC-6
    } finally {
      change({ kind: 'idle' });
    }
  }

  async function review(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Cleared at once, so the same file picked again fires `change` (AC-21).
    event.currentTarget.value = '';
    if (!file) return; // the picker closed without a file (decision 17 (b))
    setMessage(null);
    change({ kind: 'checking' });
    try {
      const result = await data.previewImport(file);
      if (result.ok) {
        change({ kind: 'pending', pending: result.value });
        return;
      }
      setMessage({ role: 'alert', text: describeImportError(result.error) });
    } catch {
      setMessage({ role: 'alert', text: GENERIC_ERROR_MESSAGE }); // decision 17 (c)
    }
    change({ kind: 'idle' });
  }

  async function restore(pending: PendingImport) {
    change({ kind: 'restoring', pending });
    try {
      const result = await pending.commit();
      setMessage(
        result.ok
          ? { role: 'status', text: SETTINGS_TEXTS.restored }
          : { role: 'alert', text: describeImportError(result.error) }, // AC-28
      );
    } catch {
      setMessage({ role: 'alert', text: GENERIC_ERROR_MESSAGE }); // AC-27, decision 17 (d)
    }
    closePreview();
  }

  function closePreview() {
    change({ kind: 'idle' });
    setReturnFocus((n) => n + 1);
  }

  const { busy } = turn;
  const shown = turn.last ? message : null;
  return (
    <>
      {/* Spec 014 AC-19: its line is kept while it loads, so the buttons do not move under the
          finger. null: it could not be read, and there is no line (AC-23). */}
      {backup !== null && (
        <p className={styles.lastBackup}>{backup ? formatLastBackup(backup) : '\u00a0'}</p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
          onClick={() => void download()}
        >
          {state.kind === 'preparing' ? SETTINGS_TEXTS.preparing : SETTINGS_TEXTS.download}
        </button>
        {/* The visible, labelled control; the input only opens the system picker (§6.2). */}
        <button
          ref={restoreButton}
          type="button"
          className={styles.secondary}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {state.kind === 'checking' ? SETTINGS_TEXTS.checking : SETTINGS_TEXTS.restore}
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          tabIndex={-1}
          onChange={(event) => void review(event)}
        />
      </div>
      {/* Spec 008 §6.1: below the backup buttons; the messages stay after all three (AC-1). */}
      <p className={styles.csvText}>{SETTINGS_TEXTS.csvText}</p>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.secondary}
          disabled={busy}
          onClick={() => void exportCsv()}
        >
          {state.kind === 'exporting' ? SETTINGS_TEXTS.preparingCsv : SETTINGS_TEXTS.exportCsv}
        </button>
      </div>
      {/* The status region stays mounted so "Respaldo restaurado." is announced; an alert is
          announced when it is inserted. */}
      <p role="status" className={styles.status}>
        {shown?.role === 'status' ? shown.text : ''}
      </p>
      {shown?.role === 'alert' && (
        <p role="alert" className={styles.problem}>
          {shown.text}
        </p>
      )}
      {(state.kind === 'pending' || state.kind === 'restoring') && (
        <ImportDialog
          preview={state.pending.preview}
          restoring={state.kind === 'restoring'}
          onConfirm={() => void restore(state.pending)}
          onCancel={closePreview}
        />
      )}
    </>
  );
}
