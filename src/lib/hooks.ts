import { createContext, useContext } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Settings } from '../db/types';

/** Live data hooks – components re-render automatically when IndexedDB changes. */
/** Settings are loaded once by the app shell and shared, so screens never see an unloaded state. */
export const SettingsCtx = createContext<Settings | undefined>(undefined);
export const useSettingsLive = () => useLiveQuery(() => db.settings.get('main'), []);
export const useSettings = () => useContext(SettingsCtx);
export const useExercises = () => useLiveQuery(() => db.exercises.toArray(), []) ?? [];
export const useTemplates = () => useLiveQuery(() => db.templates.toArray(), []) ?? [];
const ORDER = ['amrap-mon', 'amrap-wed', 'amrap-fri', 'rehab-full', 'mobility', 'gentle'];
const byOrder = <T extends { id: string; name: string }>(a: T, b: T) => {
  const ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name);
};
export const useAmrapTemplates = () => useLiveQuery(() => db.amrapTemplates.toArray().then((x) => x.sort(byOrder)), []) ?? [];
export const useRoutines = () => useLiveQuery(() => db.routines.toArray().then((x) => x.sort(byOrder)), []) ?? [];
export const useWorkouts = () => useLiveQuery(() => db.workouts.toArray(), []);
export const useAmraps = () => useLiveQuery(() => db.amraps.toArray(), []) ?? [];
export const useMobility = () => useLiveQuery(() => db.mobility.toArray(), []) ?? [];
export const useCardio = () => useLiveQuery(() => db.cardio.toArray(), []) ?? [];
export const useKneeLogs = () => useLiveQuery(() => db.kneeLogs.toArray(), []) ?? [];
export const useReadiness = () => useLiveQuery(() => db.readiness.toArray(), []) ?? [];
export const useBody = () => useLiveQuery(() => db.body.toArray(), []) ?? [];
export const useBlocks = () => useLiveQuery(() => db.blocks.toArray(), []) ?? [];
export const useOverrides = () => useLiveQuery(() => db.overrides.toArray(), []) ?? [];
export const usePhotos = () => useLiveQuery(() => db.photos.toArray(), []) ?? [];

export async function updateSettings(p: Partial<Settings>) {
  await db.settings.update('main', { ...p, updatedAt: Date.now() });
}
