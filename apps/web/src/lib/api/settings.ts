/**
 * A factory's settings as the board reads and changes them: each with its value and who reads it (`factorySettingsQuery`), and one of
 * them saved (`saveSetting`) through the proposal any client files, so the api judges the value and the board none.
 */
import { queryOptions } from '@tanstack/react-query';
import type { FactorySettings } from 'objects';
import { settingStands, type EditedValue } from '../settingEdit.ts';
import { factories, proposals } from './objects.ts';
import { WriteRefusal } from './read.ts';

/**
 * The settings of the factory `factory`. Read when a page needs them and after a save, never polled: the read opens the factory's files.
 * @param factory The factory's name.
 */
export const factorySettingsQuery = (factory: string) =>
  queryOptions({ queryKey: ['factories', factory, 'settings'], queryFn: () => factories.settings(factory) });

/**
 * What became of a save: the factory held the value already (`done`), or holds one somebody else wrote meanwhile, so nothing was filed
 * (`changed`), each with the settings as they now read; or a proposal was filed, and is applied (`saved`), waits on somebody else
 * (`proposed`), waits because it widens what agents may do (`widens`), or was filed and its approval refused (`unapproved`).
 */
export type SettingSaved =
  | { readonly kind: 'done' | 'changed'; readonly read: FactorySettings }
  | { readonly kind: 'saved'; readonly proposal: string; readonly read: FactorySettings | null }
  | { readonly kind: 'proposed' | 'widens'; readonly proposal: string }
  | { readonly kind: 'unapproved'; readonly proposal: string; readonly message: string };

/** The setting read again and, where it still stands as shown, its change filed; null where the Factory moved between the two. */
async function filedOver(factory: string, name: string, seen: EditedValue | null, asked: EditedValue | null) {
  const read = await factories.settings(factory);
  const kind = settingStands(seen, read.settings.find((setting) => setting.name === name)?.value ?? null, asked);
  if (kind !== 'write') return { kind, read };
  const metadata = { name: factory, resourceVersion: read.resourceVersion };
  const filed = await proposals
    .create(factory, {
      title: `Set ${name}`,
      objects: [{ kind: 'Factory', verb: 'update', metadata, spec: { settings: { [name]: asked } } }],
    })
    .catch((error: unknown) => {
      if (error instanceof WriteRefusal && error.status === 409) return null;
      throw error;
    });
  return filed && { kind, filed, savesApproved: read.savesApproved };
}

/**
 * Saves one setting of a factory, and no other: read again first, so a value somebody else wrote meanwhile is answered and never written
 * over; then filed as a proposal at the version read, and approved where the caller's own save would be and it widens no access. Rejects
 * in the api's words where the value is refused, with nothing filed.
 * @param factory The factory's name.
 * @param name The setting's name.
 * @param seen The factory's own value as the person was shown it; null for none.
 * @param asked The value to hold; null takes the factory's own off, so the setting follows its default.
 */
export async function saveSetting(factory: string, name: string, seen: EditedValue | null, asked: EditedValue | null) {
  const file = () => filedOver(factory, name, seen, asked);
  const stood = (await file()) ?? (await file());
  if (stood === null) throw new Error('The factory changed twice while this was saved. Save again.');
  if (stood.kind !== 'write') return { kind: stood.kind, read: stood.read } satisfies SettingSaved as SettingSaved;
  const proposal = stood.filed.metadata.name;
  if (!stood.savesApproved) return { kind: 'proposed', proposal } satisfies SettingSaved as SettingSaved;
  if (stood.filed.status.widens) return { kind: 'widens', proposal } satisfies SettingSaved as SettingSaved;
  const message = await proposals.approve(factory, proposal).then(
    ({ status }) => (status.phase === 'applied' ? null : (status.message ?? `it is ${status.phase}`)),
    (error: Error) => error.message,
  );
  if (message !== null) return { kind: 'unapproved', proposal, message } satisfies SettingSaved as SettingSaved;
  const read = await factories.settings(factory).catch(() => null);
  return { kind: 'saved', proposal, read } satisfies SettingSaved as SettingSaved;
}
