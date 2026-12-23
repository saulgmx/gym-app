import { Suspense, use, useEffect, useId, useRef, useState } from 'react';
import { useBackupStatus, type WipeSummary } from '@/modules/data';
import { useApp } from '../../context';
import { describeWipeError, GENERIC_ERROR_MESSAGE } from '../../errors/messages';
import { useToday } from '../../hooks/useToday';
import { downloadBackup } from './download-backup';
import { SETTINGS_TEXTS } from './texts';
import type { Turn } from './turn';
import { WipeDialog } from './WipeDialog';
import styles from './settings.module.css';

// "Borrar datos" (spec 014 §4.4 and §6, RF-43). As "Respaldo", the text shows at once and the
// button waits for `ready`.
export function WipeSection({ turn }: { turn: Turn }) {
  const titleId = useId();
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h2 id={titleId}>{SETTINGS_TEXTS.wipe}</h2>
      <p className={styles.text}>{SETTINGS_TEXTS.wipeText}</p>
      <Suspense fallback={null}>
        <WipeActions turn={turn} />
      </Suspense>
    </section>
  );
}

type State =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'open' | 'downloading' | 'wiping'; summary: WipeSummary };

type Message = { role: 'status' | 'alert'; text: string } | null;

function WipeActions({ turn }: { turn: Turn }) {
  const { data, clock, ready } = useApp();
  use(ready);
  const status = useBackupStatus(data, useToday(clock));
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [message, setMessage] = useState<Message>(null);
  const [dialogProblem, setDialogProblem] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  // As BackupSection: after Dialog gives the focus back, which may be to nothing (WebKit).
  const [returnFocus, setReturnFocus] = useState(0);

  useEffect(() => {
    if (returnFocus > 0) button.current?.focus();
  }, [returnFocus]);

  function change(next: State) {
    setState(next);
    turn.setBusy(next.kind !== 'idle');
  }

  // RN-DAT-07: a session in progress is checked here, before the dialog, and again by wipeAll.
  async function ask() {
    setMessage(null);
    setDialogProblem(null);
    change({ kind: 'checking' });
    try {
      const result = await data.prepareWipe();
      if (result.ok) {
        change({ kind: 'open', summary: result.value });
        return;
      }
      setMessage({ role: 'alert', text: describeWipeError(result.error) }); // AC-28
    } catch {
      setMessage({ role: 'alert', text: GENERIC_ERROR_MESSAGE });
    }
    change({ kind: 'idle' });
  }

  // AC-30: the dialog stays open, with its own message: the page behind it is inert.
  async function downloadFirst(summary: WipeSummary) {
    setDialogProblem(null);
    change({ kind: 'downloading', summary });
    try {
      await downloadBackup(data);
    } catch {
      setDialogProblem(GENERIC_ERROR_MESSAGE);
    }
    change({ kind: 'open', summary });
  }

  async function wipe(summary: WipeSummary) {
    change({ kind: 'wiping', summary });
    try {
      const result = await data.wipeAll();
      setMessage(
        result.ok
          ? { role: 'status', text: SETTINGS_TEXTS.wiped }
          : { role: 'alert', text: describeWipeError(result.error) }, // AC-29
      );
    } catch {
      setMessage({ role: 'alert', text: GENERIC_ERROR_MESSAGE }); // AC-27: nothing changed
    }
    close();
  }

  function close() {
    change({ kind: 'idle' });
    setReturnFocus((n) => n + 1);
  }

  const shown = turn.last ? message : null;
  return (
    <>
      <div className={styles.actions}>
        <button
          ref={button}
          type="button"
          className={styles.danger}
          disabled={turn.busy}
          onClick={() => void ask()}
        >
          {SETTINGS_TEXTS.wipeAll}
        </button>
      </div>
      {/* Always mounted, as in BackupSection, so the result is announced. */}
      <p role="status" className={styles.status}>
        {shown?.role === 'status' ? shown.text : ''}
      </p>
      {shown?.role === 'alert' && (
        <p role="alert" className={styles.problem}>
          {shown.text}
        </p>
      )}
      {state.kind !== 'idle' && state.kind !== 'checking' && (
        <WipeDialog
          summary={state.summary}
          backup={status ?? null}
          phase={state.kind}
          problem={dialogProblem}
          onDownload={() => void downloadFirst(state.summary)}
          onConfirm={() => void wipe(state.summary)}
          onCancel={close}
        />
      )}
    </>
  );
}
