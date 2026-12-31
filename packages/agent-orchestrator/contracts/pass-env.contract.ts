/**
 * What a person is told of the daemon's environment now that its runs no longer inherit it (agent-orchestrator, src/pass-env/pass-env.ts).
 *
 * - `passRefusalOf`: why one name of `NEMIA_PASS_ENV`, the variables a person lets every run inherit, is left out, or null where it is
 *   let through.
 * - `leftVariableOf`: what the readiness read says of one variable of the daemon's that no run inherits: that it reads as a credential,
 *   which belongs in a Secret, or that it is another; null where there is nothing to say of it.
 *
 * Neither is ever handed a value, so none can be in an answer. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Why a name is left out, the first that holds: it is no variable's name (`Malformed`), it is one of Nemia's own, which Nemia gives a run
 * itself or keeps from it (`Own`), or it is of the daemon's telemetry (`Telemetry`).
 */
export type PassRefusal = 'Malformed' | 'Own' | 'Telemetry';

/** One name a person wrote, and what is Nemia's. */
export type PassAsked = {
  /** The name as written. */
  readonly variable: string;
  /** Whether it is written as a variable's name is: a letter or `_`, then letters, digits and `_`. */
  readonly wellFormed: boolean;
  /** The prefixes of Nemia's own variables (`WF_`, `NEMIA_`, `AE_`). */
  readonly own: readonly string[];
  /** Whether it is of the daemon's telemetry, as the runtime says. */
  readonly telemetry: boolean;
};

const isOwn = (variable: string, own: readonly string[]) => own.some((prefix) => variable.startsWith(prefix));

const passRefusalSpec = spec<(asked: PassAsked) => PassRefusal | null>({
  ensures: {
    letThroughExactlyWhenItIsThePersons: {
      description: "A name is let through exactly where it is a variable's name, none of Nemia's own and none of the telemetry's",
      condition: ({ input: [asked], output }) =>
        (output === null) === (asked.wellFormed && !isOwn(asked.variable, asked.own) && !asked.telemetry),
    },
    aNameThatIsNoneIsSaidFirst: {
      description: "What is no variable's name is refused as that, and no other is",
      condition: ({ input: [asked], output }) => (output === 'Malformed') === !asked.wellFormed,
    },
    nemiasOwnIsSaidNext: {
      description: "A variable of Nemia's own is refused as that, its telemetry settings among them",
      condition: ({ input: [asked], output }) => (output === 'Own') === (asked.wellFormed && isOwn(asked.variable, asked.own)),
    },
  },
});

/** `passRefusalOf`'s type, which `src/pass-env/pass-env.ts` takes. */
export type PassRefusalOf = Implementation<typeof passRefusalSpec>;

/** What a variable that stays with the daemon reads as, by its name alone. */
export type LeftVariable = 'Credential' | 'Other';

/** One variable of the daemon's environment. */
export type LeftAsked = {
  /** Its name, in capitals. */
  readonly variable: string;
  /** Whether some process of a run inherits it: a session on some harness, a check or a program. */
  readonly inherited: boolean;
  /** Whether it is not the person's to move: one of Nemia's settings, of its telemetry, or one the system sets on a service. */
  readonly expected: boolean;
  /** What a credential's name ends with (`TOKEN`, `SECRET`, `_KEY`, `PASSWORD`). */
  readonly credentialEndings: readonly string[];
};

/** Whether the name ends as a credential's does. */
const readsAsCredential = (variable: string, endings: readonly string[]) => endings.some((ending) => variable.endsWith(ending));

const leftVariableSpec = spec<(asked: LeftAsked) => LeftVariable | null>({
  ensures: {
    onlyWhatStaysIsSaid: {
      description: 'A variable is said exactly where no run inherits it and it is the person’s to move',
      condition: ({ input: [asked], output }) => (output !== null) === (!asked.inherited && !asked.expected),
    },
    aCredentialIsSaidAsOne: {
      description: 'Of the variables said, one is said to be a credential exactly where its name ends as a credential’s does',
      condition: ({ input: [asked], output }) =>
        output === null || (output === 'Credential') === readsAsCredential(asked.variable, asked.credentialEndings),
    },
  },
});

/** `leftVariableOf`'s type, which `src/pass-env/pass-env.ts` takes. */
export type LeftVariableOf = Implementation<typeof leftVariableSpec>;
