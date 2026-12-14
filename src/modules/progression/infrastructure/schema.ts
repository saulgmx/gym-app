// Tables owned by the progression module (docs/modules/progression.md §2). app/db.ts composes them
// into db.version(4).stores({...}); no other module reads or writes them (P-4).
export const progressionStores: Record<'progressionSettings', string> = {
  progressionSettings: 'id',
};
