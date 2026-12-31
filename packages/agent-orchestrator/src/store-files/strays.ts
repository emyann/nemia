/**
 * What the store keeps that no row names, the pure half (contracts/stray.contract.ts): which names a walk met may be a stray
 * (`strayPlaceOf`), whose an upload's bytes are (`uploadOwner`), whether the clock may take the strays of a sweep (`strayBound`), and what
 * is done with one (`strayFate`). The rows are `strays.store.ts`'s and the sweep's step `strays.verb.ts`'s.
 */
import { bytesWords } from 'objects';
import type { FileSeen } from './products.ts';
import type { StrayBound, StrayBy, StrayFated, StrayHeld, StrayKind, StrayPlaceOf, UploadOwner } from '../../contracts/stray.contract.ts';

export type { StrayHeld, StrayKind, StrayOwner } from '../../contracts/stray.contract.ts';

/** How long a finding waits after the feed said it, before the clock removes it: 7 days, in milliseconds. */
export const STRAY_KEPT = 7 * 24 * 60 * 60 * 1000;

/**
 * The most the strays of one sweep may hold for the clock to take them, as a share of what the store's files take: past a hundredth, the
 * rows are likelier to be wrong than the files, as after a database is put back from an older copy, and a person says. The 18 closeouts
 * measured in a store of years were under 0.1 MB.
 */
const STRAY_SHARE = 0.01;

/** What the strays of any store may hold for the clock to take them, in bytes, since a hundredth of a small store is nothing: 1 MiB. */
const STRAY_FLOOR = 1024 * 1024;

/**
 * The most bytes the clock may take of a store in one sweep.
 * @param bytes What the store's files take, in bytes.
 */
export const strayMost = (bytes: number) => Math.max(STRAY_FLOOR, Math.floor(bytes * STRAY_SHARE));

/** What a folder at the top of one of the store's own folders may be a stray of. */
const folderPlace = (top: string) => (top === 'runs' ? 'run-folder' : top === 'worktrees' ? 'run-worktrees' : null);

/** Whether a name in a step's files folder is the run's own there: its closeout, what the step was given, its checks' logs. */
const isOfTheRun = ({ first, deeper }: { readonly first: string; readonly deeper: boolean }) =>
  deeper ? first === 'given' || first === 'checks' : first === 'closeout.json';

/** How long an upload's id is: `file_`, then 32 digits. */
const UPLOAD_ID_LENGTH = 37;

/** Whether `name` has the shape of an upload's id, or of the part its bytes are written to first, `<id>.part`. */
const likeAnUpload = (name: string) =>
  name.startsWith('file_') &&
  (name.length === UPLOAD_ID_LENGTH ? !name.includes('.') : name.length === UPLOAD_ID_LENGTH + 5 && name.endsWith('.part'));

/**
 * What a name a walk of the store met may be a stray of, null for one that is never judged (contracts/stray.contract.ts).
 * @param met The name, where it is and what it is.
 */
export const strayPlaceOf: StrayPlaceOf = (met) => {
  const { top, name, is, inside } = met;
  if (top === 'checks') return inside === null && is === 'file' && name.endsWith('.closeout.json') ? 'check-closeout' : null;
  if (name.includes('.')) return null;
  if (inside === null) return is === 'folder' ? folderPlace(top) : null;
  if (is !== 'file') return null;
  if (top === 'files') return inside.step === '' && likeAnUpload(inside.folder) ? 'upload' : null;
  if (top !== 'runs' || inside.folder !== 'artifacts') return null;
  return isOfTheRun(inside) ? null : 'step-file';
};

/**
 * Whose the bytes of an upload are (contracts/stray.contract.ts).
 * @param seen Whether a row names them, and when they were last written.
 * @param now The time now, in milliseconds.
 * @param freshFor How long bytes just written may still be coming, in milliseconds.
 */
export const uploadOwner: UploadOwner = (seen, now, freshFor) => {
  if (seen.named) return 'Row';
  return now - seen.writtenMs < freshFor ? 'Unsure' : 'Nobody';
};

/**
 * Who lets the strays of a sweep go (contracts/stray.contract.ts).
 * @param met What they come to.
 * @param most The most bytes the clock may take (`strayMost`).
 */
export const strayBound: StrayBound = (met, most) => (met.runFolders > 0 || met.bytes > most ? 'Person' : 'Clock');

/** What is done with bytes nobody's row names, whose removal has not begun. */
const unnamedFate = (checkout: boolean, held: StrayHeld | null, by: StrayBy, now: number, keptFor: number) => {
  const waits = held !== null && held.waits;
  if (checkout || by === 'Person') return waits ? 'leave' : 'wait';
  if (held === null || waits) return 'find';
  return now - held.foundMs >= keptFor ? 'remove' : 'leave';
};

/**
 * What is done with bytes looked at now (contracts/stray.contract.ts).
 * @param seen What is known of them now.
 * @param held The row of their finding, or null where they have none.
 * @param by Who lets the strays of this sweep go.
 * @param now The time now, in milliseconds.
 * @param keptFor How long a finding waits, in milliseconds.
 */
export const strayFate: StrayFated = (seen, held, by, now, keptFor) => {
  if (!seen.there) return held === null ? 'leave' : held.removing ? 'say' : 'forget';
  if (seen.owner === 'Unsure') return 'leave';
  if (seen.owner === 'Row') return held === null ? 'leave' : 'forget';
  if (held !== null && held.removing) return seen.checkout ? 'leave' : 'remove';
  return unnamedFate(seen.checkout, held, by, now, keptFor);
};

/** The files a walk met in the files folders of a run's steps, by the folder's name, then by path from it. */
export type FilesMet = Map<string, Map<string, FileSeen>>;

/** A stray by what it is and its name (`strays`), never by a path. */
export type StrayName = { readonly kind: StrayKind; readonly name: string };

/** A stray and its size in bytes, null where it was not read. */
export type StraySized = StrayName & { readonly size: number | null };

/**
 * A stray's kind and name as one key.
 * @param stray The stray.
 */
export const strayKey = (stray: StrayName) => `${stray.kind} ${stray.name}`;

/**
 * The name of a file in a step's files folder as a stray.
 * @param run The run's id.
 * @param folder The name of the step's folder.
 * @param path The file's path from it.
 */
export const stepFileName = (run: string, folder: string, path: string) => `${run}/${folder}/${path}`;

/**
 * The run, the step's folder and the path a stray of a step's files is named by (`stepFileName`).
 * @param name The stray's name.
 */
export const stepFileOf = (name: string) => {
  const [run = '', folder = '', ...rest] = name.split('/');
  return { run, folder, path: rest.join('/') };
};

/**
 * The name of an upload's bytes, or of the part they are written to first, as a stray.
 * @param namespace The upload's namespace.
 * @param file The name of the file: the upload's id, or `<id>.part`.
 */
export const uploadName = (namespace: string, file: string) => `${namespace}/${file}`;

/**
 * The namespace and the name of the file an upload is named by as a stray (`uploadName`).
 * @param name The stray's name.
 */
export const uploadOf = (name: string) => {
  const [namespace = '', ...rest] = name.split('/');
  return { namespace, file: rest.join('/') };
};

/**
 * Whether a stray is the part of an upload, which no row ever names: what a send cut short left, whatever the rows say of the rest.
 * @param stray The stray.
 */
export const isPart = (stray: StrayName) => stray.kind === 'upload' && stray.name.endsWith('.part');

/**
 * The name of a transcript as a stray.
 * @param harness The harness that keeps it.
 * @param factory The name of the folder of the factory it is under.
 * @param session The session's id.
 */
export const transcriptName = (harness: string, factory: string, session: string) => `${harness}/${factory}/${session}`;

/**
 * The harness, the factory's folder and the session a transcript is named by (`transcriptName`).
 * @param name The stray's name.
 */
export const transcriptOf = (name: string) => {
  const [harness = '', factory = '', ...rest] = name.split('/');
  return { harness, factory, session: rest.join('/') };
};

/** Where a person finds a stray of each kind, from the store's root. */
const PLACES: Readonly<Record<StrayKind, (name: string) => string>> = {
  'run-folder': (name) => `runs/${name}`,
  'run-worktrees': (name) => `worktrees/${name}`,
  'check-closeout': (name) => `checks/${name}.closeout.json`,
  upload: (name) => `files/${name}`,
  'step-file': (name) => {
    const { run, folder, path } = stepFileOf(name);
    return `runs/${run}/artifacts/${folder}/${path}`;
  },
  transcript: (name) => {
    const { harness, factory, session } = transcriptOf(name);
    return `transcript ${session} in factories/${factory}/harness/${harness}`;
  },
};

/**
 * Where a person finds a stray, from the store's root.
 * @param stray The stray.
 */
export const strayWhere = (stray: StrayName) => PLACES[stray.kind](stray.name);

/** How many strays a line of the feed names before it says how many more there are. */
const NAMED = 5;

/** How many strays there are, what they come to, and where the first few are. */
const straysSaid = (strays: readonly StraySized[]) => {
  const size = bytesWords(strays.reduce((sum, one) => sum + (one.size ?? 0), 0));
  const more = strays.length > NAMED ? ` and ${strays.length - NAMED} more` : '';
  return `${strays.length}, ${size} in all: ${strays.slice(0, NAMED).map(strayWhere).join(', ')}${more}`;
};

/**
 * What the feed says of strays the clock will take: when they go, and how to keep them.
 * @param strays Those found.
 * @param goesMs When they go, in milliseconds.
 */
export const foundNote = (strays: readonly StraySized[], goesMs: number) =>
  `${straysSaid(strays)}. No run, card or proposal names them, so they are removed from ${new Date(goesMs).toISOString().slice(0, 16).replace('T', ' ')} UTC. To keep one, move it out of the store's folder before then. nemia prune --strays lists them all.`;

/**
 * What the feed says of strays that wait on a person.
 * @param strays Those found.
 */
export const waitsNote = (strays: readonly StraySized[]) =>
  `${straysSaid(strays)}. No run, card or proposal names them, and Nemia removes none by itself: if the database was put back from an older copy, put the newer one back. nemia prune --strays lists them all, and removes them on your word, but a git checkout, which is yours to remove.`;

/**
 * What the feed says of strays removed.
 * @param strays Those removed.
 */
export const removedNote = (strays: readonly StraySized[]) => straysSaid(strays);
