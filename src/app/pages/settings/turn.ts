/**
 * One thing at a time across the sections of Ajustes that touch the data (spec 014 §6). Backup and
 * wipe share the turn that SettingsPage keeps: while one is busy the buttons of both are disabled,
 * and only the last one that acted shows its message, so an old "Respaldo restaurado." never stays
 * next to "Datos borrados."
 */
export interface Turn {
  /** Either section is doing something. */
  busy: boolean;
  /** This section was the last to act. */
  last: boolean;
  setBusy: (busy: boolean) => void;
}

export type TurnOwner = 'backup' | 'wipe';

export interface Activity {
  by: TurnOwner;
  busy: boolean;
}
