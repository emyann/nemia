/**
 * Whether a variable written in the `env:` of a step or of a check is taken, and why it is not (agent-orchestrator,
 * src/variables/variable.ts, `variableRefusal`; no code yet): the one judgement a workflow's loader, a proposal of one and a command asked
 * in a run's folder all make. And from which workflow folders a Secret may be named at all (`namesSecrets`). Pure.
 *
 * What names a variable is judged as it is written, never its value: a value is a plain text or a reference to a key of a Secret, and what
 * the reference points at is asked when a process starts.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How the value of a variable reads: a plain text, a reference to a key of a Secret (`{ valueFrom: { secretKeyRef } }`), or neither. */
export type VariableValue = 'text' | 'reference' | 'other';

/** What is known of a variable where it is written. */
export type VariableAsked = {
  readonly name: string;
  /** Whether the name is one a shell can hold: a letter or an underscore, then letters, digits and underscores. */
  readonly named: boolean;
  readonly value: VariableValue;
  /** Whether the harness's own block, the step's or its agent's, gives the process a variable of this name too. */
  readonly beside: boolean;
  /** Whether what runs the process sets this variable itself: a harness's own for a session, the caches' for a check or a command. */
  readonly owned: boolean;
};

/**
 * Why a variable is not taken: its name is none a shell holds (`NotAName`), it is one Nemia sets on every process of a run (`Reserved`), it
 * is one of what runs the process (`Owned`), it is written in the harness's block too (`Twice`), or its value is neither a text nor a
 * reference (`NotAValue`).
 */
export type VariableRefusal = 'NotAName' | 'Reserved' | 'Owned' | 'Twice' | 'NotAValue';

/** Whether Nemia sets variables of this name itself: the run's own, the session's token among them. */
const reserved = (name: string) => name.startsWith('WF_') || name.startsWith('NEMIA_');

const variableRefusalSpec = spec<(asked: VariableAsked) => VariableRefusal | null>({
  ensures: {
    onlyAName: {
      description: 'A name no shell can hold is refused as no name, whatever else is wrong with it',
      condition: ({ input: [a], output }) => (output === 'NotAName') === !a.named,
    },
    neverOneTheRunSets: {
      description: "A variable of Nemia's own, `WF_…` or `NEMIA_…`, is refused, so no Secret stands in for a session's token or folders",
      condition: ({ input: [a], output }) => (output === 'Reserved') === (a.named && reserved(a.name)),
    },
    neverOneTheProcessOwns: {
      description: 'A variable that what runs the process sets itself is refused, so none is lost under it without a word',
      condition: ({ input: [a], output }) => (output === 'Owned') === (a.named && !reserved(a.name) && a.owned),
    },
    neverInTwoPlaces: {
      description: "A variable the harness's block gives too is refused, so no reader has to know which of the two wins",
      condition: ({ input: [a], output }) => (output === 'Twice') === (a.named && !reserved(a.name) && !a.owned && a.beside),
    },
    everyOtherIsTaken: {
      description: 'A variable with a name of its own is taken exactly where its value is a text or a reference',
      condition: ({ input: [a], output }) =>
        !a.named || reserved(a.name) || a.owned || a.beside || output === (a.value === 'other' ? 'NotAValue' : null),
    },
  },
});

/** The type of the variable's judgement, which the code takes. */
export type VariableRefused = Implementation<typeof variableRefusalSpec>;

/** Whether `p` lies inside the folder `folder`. */
const inside = (folder: string, p: string) => p.startsWith(folder + '/');

const namesSecretsSpec = spec<(dir: string, kept: readonly string[]) => boolean>({
  ensures: {
    neverFromElsewhere: {
      description: 'A workflow in a folder that changes without a proposal, a repository above all, names no Secret',
      condition: ({ input: [dir, kept], output }) => !output || kept.some((folder) => inside(folder, dir)),
    },
    theKeptOnesMay: {
      description: "A workflow of the factory's tree, of the store or of Nemia's own, which only an approved write changes, may name one",
      condition: ({ input: [dir, kept], output }) => output || !kept.some((folder) => inside(folder, dir)),
    },
  },
});

/**
 * The type of `namesSecrets`: whether the workflow in `dir` may name a Secret, `kept` being the folders of workflows only an approved write
 * changes, each path absolute and resolved, no slash at its end.
 */
export type NamesSecrets = Implementation<typeof namesSecretsSpec>;
