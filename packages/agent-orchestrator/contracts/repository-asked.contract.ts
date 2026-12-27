/**
 * Which commit of a factory's repository a read is of (agent-orchestrator, src/repository/repository.ts), from what the read was asked:
 * a run (`run`), a branch, tag or commit (`ref`), and the commit an earlier page was read at (`pinned`, carried by its `continue`
 * token). A run and a ref together are refused, the door's `Invalid`. Whether the repository has what is named, and when its base
 * branch is fetched first, are the door's: a test holds them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a read is of: the commit of an earlier page, a run's branch, a ref by its name, or the base branch; or its refusal. */
export type RepositoryAsked =
  | { readonly at: 'commit'; readonly commit: string }
  | { readonly at: 'run'; readonly run: string }
  | { readonly at: 'ref'; readonly ref: string }
  | { readonly at: 'base' }
  | { readonly refused: 'both' };

/** Whether a read names both a run and a ref, which are two places to read. */
const bothNamed = (run: string | null, ref: string | null) => run !== null && ref !== null;

const repositoryAskedSpec = spec<(run: string | null, ref: string | null, pinned: string | null) => RepositoryAsked>({
  ensures: {
    refusedExactlyWhenBothNamed: {
      description: 'A read is refused exactly when it names both a run and a ref, whichever page it asks',
      condition: ({ input: [run, ref], output }) => 'refused' in output === bothNamed(run, ref),
    },
    laterPagesStayAtTheirCommit: {
      description: 'A later page is read at the commit its first page was, though the branch has moved since',
      condition: ({ input: [run, ref, pinned], output }) =>
        pinned === null || bothNamed(run, ref) || ('at' in output && output.at === 'commit' && output.commit === pinned),
    },
    aRunIsReadAsThatRun: {
      description: 'A first page that names a run is of that run and of no other',
      condition: ({ input: [run, ref, pinned], output }) =>
        run === null || ref !== null || pinned !== null || ('at' in output && output.at === 'run' && output.run === run),
    },
    aRefIsReadAsNamed: {
      description: 'A first page that names a ref is of that ref, as it was named',
      condition: ({ input: [run, ref, pinned], output }) =>
        ref === null || run !== null || pinned !== null || ('at' in output && output.at === 'ref' && output.ref === ref),
    },
    theBaseWhenNothingIsNamed: {
      description: 'A read is of the base branch exactly when it names nothing',
      condition: ({ input: [run, ref, pinned], output }) =>
        ('at' in output && output.at === 'base') === (run === null && ref === null && pinned === null),
    },
  },
});

/** `repositoryAsked`'s type, which `src/repository/repository.ts` takes. */
export type RepositoryAskedOf = Implementation<typeof repositoryAskedSpec>;
