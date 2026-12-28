/**
 * What the address's `?view=` names (`viewOf`, src/lib/viewAddress.ts): a file one of a run's steps has, `<step>/<path>`, or one its gate
 * asks a yes for, `.gate/<step>/<path>`, which the viewer's sheet opens. No step's name starts with a dot (`stepNameRefusal`,
 * packages/agent-orchestrator/src/folder/folder.ts) nor holds a `/`, so a gate's address is no step's, and an address written before
 * there was one reads as it did. That what `viewValue` writes is read back is `test/tryAddress.test.ts`'s: it is of two functions. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A file the viewer's sheet shows: one a step has (`step`) or one its gate asks about (`gate`), the step's name, and the file's path, from
 * the step's folder or from the root of the repository.
 */
export type ViewedAt = { readonly of: 'step' | 'gate'; readonly step: string; readonly path: string };

/** What a gate's address starts with. */
const GATE = '.gate/';

/** What an address says after the word that tells a gate's. */
const named = (value: string) => (value.startsWith(GATE) ? value.slice(GATE.length) : value);

const viewOfSpec = spec<(value: string) => ViewedAt | undefined>({
  ensures: {
    aGatesIsTold: {
      description: 'A file is one a gate asks about exactly when its address starts with `.gate/`',
      condition: ({ input: [value], output }) => output === undefined || (output.of === 'gate') === value.startsWith(GATE),
    },
    theStepIsUpToTheFirstSlash: {
      description: 'The step is what comes before the first `/`, so it holds none',
      condition: ({ input: [value], output }) =>
        output === undefined || output.step === named(value).slice(0, Math.max(0, named(value).indexOf('/'))),
    },
    thePathIsTheRest: {
      description: 'The path is all that follows the step and its `/`, each `/` of its own kept',
      condition: ({ input: [value], output }) => output === undefined || output.path === named(value).slice(output.step.length).slice(1),
    },
    noneWithoutBoth: {
      description: 'An address names no file exactly when it has no `/`, no step before it or no path after it',
      condition: ({ input: [value], output }) => {
        const slash = named(value).indexOf('/');
        return (output === undefined) === (slash <= 0 || slash === named(value).length - 1);
      },
    },
  },
});

/** `viewOf`'s type, which src/lib/viewAddress.ts takes. */
export type ViewOf = Implementation<typeof viewOfSpec>;
