/**
 * A factory's settings as the board reads them: each with its value and who reads it. One is saved by `src/lib/saveSetting.ts`.
 */
import { queryOptions } from '@tanstack/react-query';
import { factories } from './objects.ts';

/**
 * The settings of the factory `factory`. Read when a page needs them and after a save, never polled: the read opens the factory's files.
 * @param factory The factory's name.
 */
export const factorySettingsQuery = (factory: string) =>
  queryOptions({ queryKey: ['factories', factory, 'settings'], queryFn: () => factories.settings(factory) });
