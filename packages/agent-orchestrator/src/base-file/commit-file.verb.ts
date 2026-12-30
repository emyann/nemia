/**
 * One file of a run's repository at a commit its caller judged may be asked: what the run's place holds there, served or refused in the
 * words the reads at a commit share (`GATE_FILE`, `CHANGED_FILE`). A verb: it asks the place.
 */
import { ByteSize, Effect } from 'effect';
import { FILE_LIMIT } from 'objects';
import type { BaseFileVerdict } from '../../contracts/base-file.contract.ts';
import { PlaceService } from '../place/place.store.ts';
import type { RepositoryRun } from '../record/record.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { baseFileVerdict } from './base-file.ts';
import { MOST, type Refusing, seenIn } from './base-file.verb.ts';

/** What is read: the run's id, the file's path from its repository's root, and the commit. */
type FileAsked = { readonly name: string; readonly file: string; readonly at: string };

/** Each reason a commit gives no file, in its words: `said` the place's own where it gave any. */
const REFUSING: {
  readonly [V in Exclude<BaseFileVerdict, 'served' | 'unheard' | 'no-base'>]: (asked: FileAsked, said?: string) => Refusing;
} = {
  'base-unreadable': ({ name, at }, said) => ({
    why: `The commit ${at} can no longer be read in the repository of run '${name}'${said === undefined ? '' : ` (${said})`}: bring it back there, then ask again.`,
    cause: { reason: 'FieldValueNotFound', field: 'query.at' },
  }),
  absent: ({ file, at }) => ({
    why: `There is no file '${file}' at ${at}: a file the branch added has none before, and one it removed has none after. Ask at an address the list of the files gives.`,
    cause: { reason: 'FieldValueNotFound', field: 'params.file' },
  }),
  'not-a-file': ({ file, at }) => ({
    why: `'${file}' is no file at ${at}: it is a directory, a link or a repository of its own, and none is followed. Look at it in the repository itself.`,
    cause: { reason: 'FieldValueNotSupported', field: 'params.file' },
  }),
  'too-large': ({ file, at }) => ({
    why: `'${file}' at ${at} is larger than the ${ByteSize.format(FILE_LIMIT)} a read serves: read it in the repository itself.`,
    cause: { reason: 'FieldValueInvalid', field: 'params.file' },
  }),
};

/**
 * The bytes of the file asked, or `unheard`, the place's words where it gave no answer in time, to be asked again. `NotFound` for a commit
 * that can no longer be read and for a path with no file there, each told by its cause; `Invalid` for a file past `FILE_LIMIT`.
 * @param run The run, whose repository is read.
 * @param asked The run's id, the file and the commit.
 */
export const fileAtCommit = Effect.fnUntraced(function* (run: RepositoryRun, asked: FileAsked) {
  const { name, file, at } = asked;
  const seen = seenIn(yield* (yield* PlaceService).ask('read', { repo: run.repo, at: [at], paths: [file], most: MOST }), at, file);
  const verdict = baseFileVerdict(seen.looked, MOST);
  if (verdict === 'unheard') return { unheard: seen.said ?? 'its place gave no answer' };
  if (verdict === 'served' && seen.at?.kind === 'file' && seen.at.bytes !== null) return { file: seen.at.bytes };
  if (verdict === 'served' || verdict === 'no-base')
    return yield* Effect.die(new Error(`the place read '${file}' at ${at} for run '${name}' and gave no bytes of it`));
  const { why, cause } = REFUSING[verdict](asked, seen.said);
  const details = { kind: 'Run', name, causes: [cause] } as const;
  return yield* Effect.fail(verdict === 'too-large' ? new Invalid({ message: why, details }) : new NotFound({ message: why, details }));
});
