/**
 * What an approval of the board's candidate pictures does (apps/web, `.storybook/approved.ts`, `approvalOf`, which
 * `test/e2e/stories/approve.ts` runs): a candidate is a
 * story's picture drawn by `npm run stories -- --candidates` beside its approved one, `test/candidates/<picture>.png` against
 * `test/approved/<picture>.png` (`<picture>` the story's id, `light/<story id>` for a light canary's light picture), and an approval
 * moves each candidate a review named over its approved picture.
 *
 * It is all or nothing: a review that named a picture that is neither a candidate the tree holds nor already in place, or left a
 * candidate it holds unnamed, approves none, so a candidate no review named never reaches the approved pictures and a name that
 * matches nothing is never taken as approval of another. A name already in place (an earlier approval moved its candidate, and its
 * approved picture holds what that candidate held) is settled, not unknown: approving the same names again moves nothing and passes.
 *
 * The facts are read by the caller, never here: the pictures the review named (from its closeout's `approved`, each candidate's path
 * made a picture name), the candidates the tree holds (the files under `test/candidates`, each made a picture name), and the pictures
 * already in place (no candidate left, and the approved picture's bytes those of the candidate git last held).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What an approval does: moves every candidate named, or refuses and moves none. */
export type Approval = {
  /** `approve` when every candidate held was named and every name is a candidate held; `refused` otherwise. */
  readonly kind: 'approve' | 'refused';
  /** The pictures whose candidate is moved over the approved picture, in the order of the candidates held; none on a refusal. */
  readonly move: readonly string[];
  /** A picture named that has no candidate on the tree and is not already in place, in the order of the names. */
  readonly unknown: readonly string[];
  /** A picture named that has no candidate on the tree and is already in place, in the order of the names. */
  readonly settled: readonly string[];
  /** A candidate on the tree that was not named, in the order of the candidates held. */
  readonly unnamed: readonly string[];
};

/** Whether `list` holds no value twice: none is among those before it. */
const once = (list: readonly string[]) => list.every((one, at) => !list.slice(0, at).includes(one));

/** Whether `out` holds exactly the values of `from` that `keep` keeps, and nothing else. */
const exactly = (out: readonly string[], from: readonly string[], keep: (one: string) => boolean) =>
  from.every((one) => out.includes(one) === keep(one)) && out.every((one) => from.includes(one));

const approvalSpec = spec<(named: readonly string[], held: readonly string[], inPlace: readonly string[]) => Approval>({
  ensures: {
    unknownExactly: {
      description: 'A name is unknown exactly when the tree holds no candidate of it and it is not already in place',
      condition: ({ input: [named, held, inPlace], output }) =>
        exactly(output.unknown, named, (one) => !held.includes(one) && !inPlace.includes(one)),
    },
    settledExactly: {
      description: 'A name is settled exactly when the tree holds no candidate of it and it is already in place',
      condition: ({ input: [named, held, inPlace], output }) =>
        exactly(output.settled, named, (one) => !held.includes(one) && inPlace.includes(one)),
    },
    unnamedExactly: {
      description: 'A candidate is unnamed exactly when the review did not name it',
      condition: ({ input: [named, held], output }) => exactly(output.unnamed, held, (one) => !named.includes(one)),
    },
    approvesExactlyWhenAllMatch: {
      description: 'An approval goes through exactly when no name is unknown and no candidate is unnamed',
      condition: ({ output }) => (output.kind === 'approve') === (output.unknown.length === 0 && output.unnamed.length === 0),
    },
    refusalMovesNone: {
      description: 'A refused approval moves no candidate',
      condition: ({ output }) => output.kind === 'approve' || output.move.length === 0,
    },
    approvalMovesEveryCandidate: {
      description: 'An approval moves exactly the candidates the tree holds',
      condition: ({ input: [, held], output }) => output.kind === 'refused' || exactly(output.move, held, () => true),
    },
    movesOnlyNamed: {
      description: 'No candidate is moved that the review did not name',
      condition: ({ input: [named], output }) => output.move.every((one) => named.includes(one)),
    },
    moveEachOnce: {
      description: 'An approval moves as many candidates as the tree holds, so each is moved once where the candidates are named once',
      condition: ({ input: [, held], output }) => output.kind === 'refused' || output.move.length === held.length,
    },
    unknownOnce: {
      description: 'The unknown names are said once each where the names are',
      condition: ({ input: [named], output }) => !once(named) || once(output.unknown),
    },
    unnamedOnce: {
      description: 'The unnamed candidates are said once each where the candidates are',
      condition: ({ input: [, held], output }) => !once(held) || once(output.unnamed),
    },
  },
});
export type ApprovalOf = Implementation<typeof approvalSpec>;
