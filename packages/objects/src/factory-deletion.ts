/** The delete of a factory as an object the api serves: what was asked, how far it is, and what it waits on. */
import { Schema } from 'effect';
import { describedNumber } from './meta.ts';
import { FACTORY_DELETION_STATES, PRODUCT_FATES } from './words-deletion.ts';

/** Files counted, with their bytes. */
const Counted = Schema.Struct({
  files: describedNumber('How many files that is.'),
  bytes: describedNumber('Their sizes summed, in bytes.'),
});

/**
 * The delete of a factory (`DELETE /api/factories/<name>`, read on at `GET …/deletion`): what was asked, how far it is, and what stands
 * in its way. It goes on in the daemon until nothing of the factory is left: its runs first, its record, its secrets and its folder last.
 */
export const FactoryDeletion = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory deleted.' }),
  state: Schema.Literals(FACTORY_DELETION_STATES).annotate({
    description: 'How far it is: removing, while anything of the factory is left; removed, once nothing is.',
  }),
  products: Schema.Literals(PRODUCT_FATES).annotate({
    description: "What becomes of the files its runs' steps produced: keep, they stay on the disk; delete, they go with their runs.",
  }),
  cancelRuns: Schema.Boolean.annotate({ description: 'Whether it cancels the runs that are not finished, rather than wait for them.' }),
  askedAt: Schema.String.annotate({ description: 'When the delete was asked, as an ISO 8601 time.' }),
  runs: Schema.Struct({
    removed: describedNumber('How many of its runs are removed.'),
    left: describedNumber('How many of its runs are still there.'),
  }).annotate({ description: 'Its runs, removed and still there.' }),
  kept: Counted.annotate({ description: 'The files kept of the runs removed so far.' }),
  keptIn: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The namespace the kept files are listed in from then on, each saying the factory it came from (spec.factory); absent until they are there, or where none was kept.',
    }),
  ),
  keptLine: Schema.optionalKey(
    Schema.String.annotate({ description: 'The line a person types to list the kept files; absent where keptIn is.' }),
  ),
  transcripts: Schema.Struct({
    left: describedNumber('How many transcripts stay where they are.'),
    folders: Schema.Array(Schema.String).annotate({
      description: 'The folders they are in, each once, paths on the machine Nemia runs on.',
    }),
  }).annotate({ description: "The transcripts it left, those in the person's own harness folder, which Nemia never touches, among them." }),
  waiting: Schema.Array(
    Schema.Struct({
      run: Schema.String.annotate({ description: 'The run still there.' }),
      why: Schema.String.annotate({ description: 'Why it is still there, and what would let it go.' }),
    }),
  ).annotate({ description: 'The runs it waits on, each with why; tried again until they go.' }),
  message: Schema.optionalKey(
    Schema.String.annotate({
      description: 'Why the last pass stopped, where it failed on something other than a run; tried again by itself.',
    }),
  ),
}).annotate({ identifier: 'FactoryDeletion' });
export type FactoryDeletion = typeof FactoryDeletion.Type;

/** The query a factory's delete is asked with: what becomes of the files, and whether its unfinished runs are cancelled. */
export const deletionQuery = {
  products: Schema.optionalKey(
    Schema.Literals(PRODUCT_FATES).annotate({
      description:
        "What becomes of the files its runs' steps produced: keep, they stay on the disk and are listed under the default factory; delete, they go too. keep where left out.",
    }),
  ),
  cancelRuns: Schema.optionalKey(
    Schema.String.annotate({
      description: 'true to cancel its runs that are not finished and wait for them; left out, one such run refuses the delete.',
    }),
  ),
};
