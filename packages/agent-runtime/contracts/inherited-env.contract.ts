/**
 * Whether a process the engine starts for a task inherits one variable of the engine's own environment (agent-runtime,
 * src/harness/inherited-env.ts, `inherits`). A process inherits what any program needs
 * to run on this machine, what its harness signs in by, and what the engine was told by name to let through. Everything else stays: a
 * token exported to the engine reaches no task by being there. What a task is given by name (`config.env`, `config.secretEnv`) is laid
 * over this and is not judged here. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Variables by name, and by the prefix their names begin with (`LC_`). */
export type VariableNames = { readonly names: readonly string[]; readonly families: readonly string[] };

/** One variable of the engine's environment, and what each list says. */
export type InheritanceAsked = {
  /** The variable's name. */
  readonly variable: string;
  /** What any program needs to run on this machine: a path, a home, a locale, a proxy, a certificate's file. */
  readonly basics: VariableNames;
  /** What the process's own harness signs in by and is found by; none for a harness that names none. */
  readonly harness: VariableNames;
  /** What the engine's caller named to let through to every task. */
  readonly allowed: readonly string[];
  /** Where this machine's own sign-ins answer: the ssh agent, the login's message bus. */
  readonly signIns: readonly string[];
  /** Whether the process runs on the host, outside the wall, as a privileged harness's does. */
  readonly onHost: boolean;
  /** The engine's own telemetry, which a task's process would export as the engine. */
  readonly telemetry: VariableNames;
};

/** Whether `variable` is one of `of`, by its name or its family. */
const among = (variable: string, of: VariableNames) =>
  of.names.includes(variable) || of.families.some((family) => variable.startsWith(family));

const inheritsSpec = spec<(asked: InheritanceAsked) => boolean>({
  ensures: {
    nothingUnnamedIsInherited: {
      description: 'A variable no list names stays with the engine, whatever it is called and wherever the process runs',
      condition: ({ input: [asked], output }) =>
        !output ||
        among(asked.variable, asked.basics) ||
        among(asked.variable, asked.harness) ||
        asked.allowed.includes(asked.variable) ||
        asked.signIns.includes(asked.variable),
    },
    theTelemetryNeverIs: {
      description: "The engine's own telemetry reaches no task's process, even where another list names it",
      condition: ({ input: [asked], output }) => !among(asked.variable, asked.telemetry) || !output,
    },
    whatItNeedsIs: {
      description: 'What any program needs, what the harness signs in by and what the caller let through reach the process, the telemetry apart',
      condition: ({ input: [asked], output }) =>
        among(asked.variable, asked.telemetry) ||
        !(
          among(asked.variable, asked.basics) ||
          among(asked.variable, asked.harness) ||
          asked.allowed.includes(asked.variable)
        ) ||
        output,
    },
    theMachinesSignInsStayOnTheHost: {
      description: "Where the machine's own sign-ins answer is told to what runs on the host, and to no other unless a list names it",
      condition: ({ input: [asked], output }) =>
        among(asked.variable, asked.telemetry) ||
        !asked.signIns.includes(asked.variable) ||
        among(asked.variable, asked.basics) ||
        among(asked.variable, asked.harness) ||
        asked.allowed.includes(asked.variable) ||
        output === asked.onHost,
    },
  },
});

/** `inherits`' type, which `src/harness/inherited-env.ts` takes: whether the process is started with the variable. */
export type Inherits = Implementation<typeof inheritsSpec>;
