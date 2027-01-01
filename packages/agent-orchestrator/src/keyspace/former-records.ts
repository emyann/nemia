/**
 * Which file of a store is a record an earlier release kept as a file, proved law by law (`contracts/former-record.contract.ts`) and asked
 * once of a store, as the first release that reads none of them opens its database (`former-records.store.ts`). Pure.
 */
import type { FileMet, FormerRecordOf } from '../../contracts/former-record.contract.ts';

/** Whether `name` is something and then `end`, and not hidden. */
const named = (name: string, end: string) => name.length > end.length && name.endsWith(end) && !name.startsWith('.');

/** What a file directly in a folder of the store is. */
const direct = (folder: string, name: string, fresh: boolean) => {
  if (folder === 'inbox') return named(name, '.md') ? 'card' : null;
  if (!named(name, '.json')) return null;
  if (folder === 'queue') return 'card-try';
  if (folder === 'subscriptions') return 'subscription';
  if (folder === 'factories') return 'factory';
  if (folder === 'runs') return fresh ? 'run' : null;
  if (name.length !== 69) return null;
  if (folder === 'tokens') return 'session-token';
  return folder === 'person-tokens' ? 'standing-token' : null;
};

/** What a file in a folder of one of the store's folders is. */
const within = ({ folder, name }: FileMet) => {
  if (folder === 'factories') return name === 'servers.json' || name === 'status.json' ? 'factory' : null;
  return folder === 'files' && name.startsWith('file_') && name.endsWith('.json') && name.length === 42 ? 'upload' : null;
};

/**
 * What record the file `met` is, by its name alone: null where it is none.
 * @param met The store's folder the file is under, the folder of that one it is in, or null, and its own name.
 * @param fresh Whether the store has no database yet: a run is asked of such a store alone.
 */
export const formerRecordOf: FormerRecordOf = (met, fresh) => (met.inside === null ? direct(met.folder, met.name, fresh) : within(met));
