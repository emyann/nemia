/**
 * Which file of a store is a record an earlier release kept as a file, proved law by law (`contracts/former-record.contract.ts`) and asked
 * once of a store, as the first release that reads none of them opens its database (`former-records.store.ts`); the runtime's journals are
 * asked of a store that was asked for the rest before. Pure.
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

/** Whether a file is a task's journal, or the feed, its sealed part or the settled marks the runtime kept beside them. */
const isJournal = ({ folder, inside, name }: FileMet) => {
  if (folder !== 'engine') return false;
  if (inside !== null) return inside === 'tasks' && named(name, '.jsonl');
  return name === 'feed.jsonl' || name === 'feed.sealed.jsonl' || name === 'settled.jsonl';
};

/**
 * What record the file `met` is, by its name alone: null where it is none.
 * @param met The store's folder the file is under, the folder of that one it is in, or null, and its own name.
 * @param store What the store was before this open: a run is asked only of a `new` one, and a journal alone of one already `asked`.
 */
export const formerRecordOf: FormerRecordOf = (met, store) => {
  if (isJournal(met)) return 'journal';
  if (store === 'asked') return null;
  return met.inside === null ? direct(met.folder, met.name, store === 'new') : within(met);
};
