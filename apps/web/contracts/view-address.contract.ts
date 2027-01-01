/**
 * What the address's `?view=` names (`viewOf`, src/lib/viewAddress.ts): a file one of a run's steps has, `<step>/<path>`, one its gate
 * asks a yes for, `.gate/<step>/<path>`, a picture a branch of the run changed, `.changed/<branch>:<path>`, or a file of the list of every
 * run's, `.product/<name>`, by the name the list gave it, whose run may be gone. The viewer's sheet opens it. No step's name starts with a
 * dot (`stepNameRefusal`, packages/agent-orchestrator/src/folder/folder.ts) nor holds a `/`, so none of the three is a step's, and an
 * address written before there was one reads as it did. A branch is split from the path as git writes a file at a revision
 * (`<branch>:<path>`), since its name holds `/` and git lets none hold `:`. That what `viewValue` writes is read back is
 * `test/tryAddress.test.ts`'s: it is of two functions. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A file of a step: its own (`step`), by its path from the step's folder, or its gate's (`gate`), from the repository's root. */
type OfStep = { readonly of: 'step' | 'gate'; readonly step: string; readonly path: string };

/** A picture a branch of the run changed: the branch, and its path from the repository's root. */
type OfBranch = { readonly of: 'changed'; readonly branch: string; readonly path: string };

/** A file of the list of every run's files, by the name the list gave it: it says its own run, which may be gone. */
type OfList = { readonly of: 'product'; readonly name: string };

/** A file the viewer's sheet shows. */
export type ViewedAt = OfStep | OfBranch | OfList;

/** What a gate's address starts with, what a branch's does, and what a listed file's does. */
const GATE = '.gate/';
const CHANGED = '.changed/';
const PRODUCT = '.product/';

/** Whether an address is of a step's file, its own or its gate's: it starts with neither of the other two words. */
const ofAStep = (value: string) => !value.startsWith(CHANGED) && !value.startsWith(PRODUCT);

/** What an address says after the word that tells a gate's. */
const named = (value: string) => (value.startsWith(GATE) ? value.slice(GATE.length) : value);

/** What an address of a branch's picture says after the word that tells it. */
const revision = (value: string) => value.slice(CHANGED.length);

const viewOfSpec = spec<(value: string) => ViewedAt | undefined>({
  ensures: {
    aGatesIsTold: {
      description: 'A file is one a gate asks about exactly when its address starts with `.gate/`',
      condition: ({ input: [value], output }) => output === undefined || (output.of === 'gate') === value.startsWith(GATE),
    },
    aBranchsIsTold: {
      description: 'A file is one a branch changed exactly when its address starts with `.changed/`',
      condition: ({ input: [value], output }) => output === undefined || (output.of === 'changed') === value.startsWith(CHANGED),
    },
    aListedFileIsTold: {
      description: 'A file is one of the list exactly when its address starts with `.product/`',
      condition: ({ input: [value], output }) => output === undefined || (output.of === 'product') === value.startsWith(PRODUCT),
    },
    aListedFileIsNamed: {
      description: 'An address that starts with `.product/` names the listed file all that follows names, and none where nothing follows',
      condition: ({ input: [value], output }) => {
        const name = value.slice(PRODUCT.length);
        return !value.startsWith(PRODUCT) || (name === '' ? output === undefined : output?.of === 'product' && output.name === name);
      },
    },
    theStepIsUpToTheFirstSlash: {
      description: 'The step is what comes before the first `/`, so it holds none',
      condition: ({ input: [value], output }) =>
        output === undefined ||
        output.of === 'changed' ||
        output.of === 'product' ||
        output.step === named(value).slice(0, Math.max(0, named(value).indexOf('/'))),
    },
    theStepsPathIsTheRest: {
      description: 'The path is all that follows the step and its `/`, each `/` of its own kept',
      condition: ({ input: [value], output }) =>
        output === undefined ||
        output.of === 'changed' ||
        output.of === 'product' ||
        output.path === named(value).slice(output.step.length).slice(1),
    },
    theBranchIsUpToTheFirstColon: {
      description: 'The branch is what comes before the first `:`, each `/` of its name kept',
      condition: ({ input: [value], output }) =>
        output === undefined ||
        output.of !== 'changed' ||
        output.branch === revision(value).slice(0, Math.max(0, revision(value).indexOf(':'))),
    },
    theBranchsPathIsTheRest: {
      description: 'The path is all that follows the branch and its `:`, each `:` of its own kept',
      condition: ({ input: [value], output }) =>
        output === undefined || output.of !== 'changed' || output.path === revision(value).slice(output.branch.length).slice(1),
    },
    noneWithoutBoth: {
      description: 'An address of a step names no file exactly when it has no `/`, no step before it or no path after it',
      condition: ({ input: [value], output }) => {
        const slash = named(value).indexOf('/');
        return !ofAStep(value) || (output === undefined) === (slash <= 0 || slash === named(value).length - 1);
      },
    },
    noneWithoutBranchAndPath: {
      description: 'An address of a branch names no picture exactly when it has no `:`, no branch before it or no path after it',
      condition: ({ input: [value], output }) => {
        const colon = revision(value).indexOf(':');
        return !value.startsWith(CHANGED) || (output === undefined) === (colon <= 0 || colon === revision(value).length - 1);
      },
    },
  },
});

/** `viewOf`'s type, which src/lib/viewAddress.ts takes. */
export type ViewOf = Implementation<typeof viewOfSpec>;
