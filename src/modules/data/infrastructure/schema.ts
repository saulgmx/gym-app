// Table owned by the data module (docs/modules/data.md §2): when the last backup was made. It has
// no DataPort, so it never travels in a backup. app/db.ts composes it into db.version(5) (spec 014);
// no other module reads or writes it (P-4).
export const dataStores: Record<'dataMeta', string> = {
  dataMeta: 'id',
};
