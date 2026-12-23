import { useEffect, useId, useRef } from 'react';
import type { BackupStatus, WipeSummary } from '@/modules/data';
import { Dialog } from '@/shared/ui';
import { formatWipeBackup, formatWipeSummary } from './format';
import { SETTINGS_TEXTS } from './texts';
import styles from './settings.module.css';

// The wipe confirmation (spec 014 AC-24 to AC-30, design-ajustes §5): what is lost, the last
// backup and a way to make one first. Focus starts on "Cancelar" so a stray Enter never wipes
// (P-2). While it downloads or wipes, nothing closes it.
export function WipeDialog({
  summary,
  backup,
  phase,
  problem,
  onDownload,
  onConfirm,
  onCancel,
}: {
  summary: WipeSummary;
  /** null: it could not be read, and its line is left out (AC-23). */
  backup: BackupStatus | null;
  phase: 'open' | 'downloading' | 'wiping';
  problem: string | null;
  onDownload: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const download = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const summaryId = useId();
  const warningId = useId();
  const busy = phase !== 'open';

  // Disabling the button while it downloads takes its focus away: it comes back when it ends.
  const wasDownloading = useRef(false);
  useEffect(() => {
    if (wasDownloading.current && phase === 'open') download.current?.focus();
    wasDownloading.current = phase === 'downloading';
  }, [phase]);

  return (
    <Dialog
      open
      placement="bottom"
      dismissOnBackdrop
      labelledBy={titleId}
      describedBy={`${summaryId} ${warningId}`}
      initialFocus={cancel}
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      <h2 id={titleId} className={styles.dialogTitle}>
        {SETTINGS_TEXTS.wipeTitle}
      </h2>
      <div className={styles.lines}>
        <p id={summaryId}>{formatWipeSummary(summary)}</p>
        {backup && <p>{formatWipeBackup(backup)}</p>}
      </div>
      <div className={styles.downloadFirst}>
        <button
          ref={download}
          type="button"
          className={styles.secondary}
          disabled={busy}
          onClick={onDownload}
        >
          {phase === 'downloading' ? SETTINGS_TEXTS.preparing : SETTINGS_TEXTS.downloadFirst}
        </button>
        {problem !== null && (
          <p role="alert" className={styles.problem}>
            {problem}
          </p>
        )}
      </div>
      <p id={warningId} className={styles.warning}>
        {SETTINGS_TEXTS.noUndo}
      </p>
      <div className={styles.dialogActions}>
        <button
          ref={cancel}
          type="button"
          className={styles.cancel}
          disabled={busy}
          onClick={onCancel}
        >
          {SETTINGS_TEXTS.cancel}
        </button>
        <button type="button" className={styles.replace} disabled={busy} onClick={onConfirm}>
          {phase === 'wiping' ? SETTINGS_TEXTS.wiping : SETTINGS_TEXTS.wipeConfirm}
        </button>
      </div>
    </Dialog>
  );
}
