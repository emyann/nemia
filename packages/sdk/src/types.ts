/**
 * What a program's author sees: the words of the package, each a plain type. They are written by hand, a part of what the api serves, and
 * held to it by the assignments of `src/api.ts` and `test/types.test.ts`, so no type of the api's own shows here.
 */

/** A capital letter, which a code opens on. */
type Capital =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K'
  | 'L'
  | 'M'
  | 'N'
  | 'O'
  | 'P'
  | 'Q'
  | 'R'
  | 'S'
  | 'T'
  | 'U'
  | 'V'
  | 'W'
  | 'X'
  | 'Y'
  | 'Z';

/** A code of a program's own, in CamelCase, such as `Queued`. */
export type Code = `${Capital}${string}`;

/** The type a setting's value takes. */
export type SettingType = 'string' | 'number' | 'boolean';

/** The settings a program reads, each by its name with its type. */
export type SettingTypes = Readonly<Record<string, SettingType>>;

/** The value of a setting of a type. */
type ValueOf<T extends SettingType> = T extends 'string' ? string : T extends 'number' ? number : boolean;

/** The settings of the factory as a hook is handed them, read for that call. */
export type Settings<S extends SettingTypes> = { readonly [Name in keyof S]: ValueOf<S[Name]> };

/** A key of one of the factory's Secrets, in place of a value: whoever runs the factory sets it, and it is written nowhere else. */
export type SecretValue = { readonly valueFrom: { readonly secretKeyRef: { readonly name: string; readonly key: string } } };

/** The variables a program is given, each a text or a key of a Secret, read from `process.env`. */
export type Variables = Readonly<Record<string, string | SecretValue>>;

/** A public event, by its name. */
export type EventName =
  | 'RunStarted'
  | 'RunWaiting'
  | 'RunSucceeded'
  | 'RunFailed'
  | 'RunCancelled'
  | 'StepStarted'
  | 'StepSignedOff'
  | 'StepCheckPassed'
  | 'StepCheckFailed'
  | 'StepSentBack';

/** A public event that names the step it is about. */
export type StepEventName = Exclude<EventName, 'RunStarted' | 'RunSucceeded' | 'RunFailed' | 'RunCancelled'>;

/** What a hook narrows an event to: the runs of one workflow, one step, or the runs that carry every label given. */
export type Narrowed<E extends EventName = EventName> = {
  readonly workflow?: string;
  readonly step?: E extends StepEventName ? string : never;
  readonly labels?: Readonly<Record<string, string>>;
};

/** An event of the factory. */
export type LifecycleEvent<E extends EventName = EventName> = {
  /** What tells it from every other: a hook called again for the same event reads the same id. */
  readonly id: string;
  readonly name: E;
  /** When it happened, an ISO 8601 time. */
  readonly at: string;
  /** The run it is about, by its name. */
  readonly run: string;
  readonly workflow?: string;
  /** The step it is about, on an event of a step. */
  readonly step?: string;
  /** The try of the step, from 1. */
  readonly try?: number;
  readonly message: string;
  /** The labels of the run. */
  readonly labels: Readonly<Record<string, string>>;
};

/** Where a step is in its life. */
type StepPhase = 'pending' | 'running' | 'waiting' | 'succeeded' | 'failed' | 'stopped';

/** Where a run is in its life. */
type RunPhase = StepPhase | 'cancelled';

/** A step of a run. The api serves more of it than is typed here. */
export type Step = {
  readonly name: string;
  readonly phase: StepPhase;
  /** Where it stands, in a sentence. */
  readonly message: string;
  /** The folder it works in; null where it has none yet. */
  readonly workspace: string | null;
  /** The branch its work is on; null where it has none. */
  readonly branch: string | null;
  /** Its current try; null where it has none yet. */
  readonly current: { readonly try: number; readonly outcome: 'done' | 'blocked' | null; readonly summary: string | null } | null;
};

/** A run, as the api serves it. The api serves more of it than is typed here. */
export type Run = {
  readonly metadata: {
    readonly name: string;
    readonly creationTimestamp: string;
    readonly labels: Readonly<Record<string, string>>;
  };
  readonly spec: {
    /** What the run was asked to do. */
    readonly brief: string;
    /** The repository it works on; null for a run on a folder. */
    readonly repo: string | null;
    /** The branch its result goes to; null for a run on a folder. */
    readonly branch: string | null;
    /** The commit it started from; null for a run on a folder. */
    readonly baseRef: string | null;
  };
  readonly status: {
    readonly phase: RunPhase;
    readonly steps: readonly Step[];
  };
};

/** What a step signed off with. */
export type Closeout = {
  readonly outcome: 'done' | 'blocked';
  readonly summary: string;
  readonly body: string | null;
  /** What a person has to settle, where it is blocked. */
  readonly needs: string | null;
  /** The fields its workflow asked for, by name. */
  readonly output: Readonly<Record<string, unknown>>;
};

/** How a command run in a run's folder ended, and what it printed. */
export type Ended = {
  /** Only `Exited` says anything of the work: after any other, ask again later. */
  readonly reason: 'Exited' | 'DeadlineExceeded' | 'Stopped' | 'Killed' | 'Lost' | 'NotStarted' | 'NotAdmitted';
  /** The code it exited with; null unless it exited. */
  readonly exitCode: number | null;
  /** What it waited for, where it was not started in the time it was given (`NotAdmitted`). */
  readonly message?: string;
  readonly stdout: string;
  readonly stderr: string;
};

/** What a hook asks Nemia. Each call is the program's own, so its role must allow it. A refusal is thrown as a `NemiaError`. */
export type Nemia = {
  /** Reads a run of the factory as it stands now. */
  readonly run: (name: string) => Promise<Run>;
  /** Reads the last try of a step and what it signed off with; null for a closeout it has not written. */
  readonly step: (run: string, step: string) => Promise<{ readonly try: number; readonly closeout: Closeout | null }>;
  /**
   * Runs a shell line in a folder of the run, inside the wall. A branch's own code is only ever run so. `memoryRequest` is what it asks of
   * the machine (`1Gi`); with `startTimeoutSeconds`, a line that has not started by then is taken back and ends `NotAdmitted`. `env` gives
   * the line variables from Secrets, only the keys the program's own `env` names: the branch's code holds each value.
   */
  readonly exec: (
    run: string,
    command: string,
    options?: {
      readonly workdir?: string;
      readonly timeoutSeconds?: number;
      readonly startTimeoutSeconds?: number;
      readonly memoryRequest?: string;
      readonly env?: Readonly<Record<string, SecretValue>>;
    },
  ) => Promise<Ended>;
  /** Makes any other call of the api, by its path, and answers its JSON. */
  readonly request: (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) => Promise<unknown>;
};

/** What every hook is handed. */
export type Call<S extends SettingTypes> = {
  /** The factory's name. */
  readonly factory: string;
  /** The factory's settings, read for this call. */
  readonly settings: Settings<S>;
  /** The folder this program keeps the factory's files in, which outlives a restart and an upgrade. */
  readonly stateDirectory: string;
  readonly nemia: Nemia;
  /** Prints a line of the program's log. In a program factories share, only this factory's log shows it. */
  readonly log: (line: string) => void;
  /** Aborted when the program is stopped, or no longer serves the factory. */
  readonly signal: AbortSignal;
};

/** What is written of a condition or a duty for this try; each null where nothing is. */
export type Was = {
  readonly status: 'True' | 'False' | 'Unknown' | null;
  readonly reason: Code | null;
  readonly message: string | null;
  readonly subject: string | null;
  readonly link: string | null;
};

/** What a hook on an event is handed. */
export type EventCall<S extends SettingTypes, E extends EventName> = Call<S> & { readonly event: LifecycleEvent<E> };

/** What a hook that answers a condition is handed. */
export type ConditionCall<S extends SettingTypes> = Call<S> & {
  readonly run: Run;
  /** The step that waits. */
  readonly step: Step;
  /** The try of the step the answer is about. */
  readonly try: number;
  readonly was: Was;
};

/** What a hook that answers a duty is handed. */
export type DutyCall<S extends SettingTypes> = Call<S> & {
  readonly run: Run;
  /** Which asking the answer is about, from 1. */
  readonly try: number;
  readonly was: Was;
};

/** The code of an answer: one of the states declared, or any code where none is. */
type Said<R extends Code> = Code extends R ? { readonly reason?: Code } : { readonly reason: R };

/** One command of a fix, with its arguments. */
type RemedyAct = {
  readonly command: string;
  readonly args: Readonly<
    Record<
      string,
      | { readonly value: string | number | boolean | readonly string[] }
      | { readonly choice: readonly (string | number)[]; readonly before?: string }
      | { readonly open: string; readonly before?: string }
    >
  >;
};

/** A way out of a False: commands to run in order, or a hint in words. */
export type Remedy =
  | { readonly name: string; readonly acts: readonly RemedyAct[] }
  | { readonly name: string; readonly hint: string; readonly link?: string };

/** What a condition's answer is about: a short line such as `#12`, and the web address that opens it. */
type About = { readonly message?: string; readonly subject?: string; readonly link?: string };

/** An answer to a condition: True lets the step go on, False refuses it, Unknown is asked again. */
export type Answer<R extends Code = Code> = Said<R> &
  About &
  (
    | { readonly status: 'True'; readonly unblock?: never; readonly remedies?: never; readonly again?: never }
    | {
        readonly status: 'False';
        /** Who mends it: the check run again, the step tried again, or a person. */
        readonly unblock?: 'recheck' | 'retry' | 'person';
        /** The ways out, the recommended one first. */
        readonly remedies?: readonly Remedy[];
        readonly again?: never;
      }
    | {
        readonly status: 'Unknown';
        /** How many seconds until it is asked again; 30 where left out, and never less than 1. */
        readonly again?: number;
        readonly unblock?: never;
        readonly remedies?: never;
      }
  );

/** An answer to a duty: True is done, False failed and is asked again, Unknown is under way and is asked again. */
export type DutyAnswer<R extends Code = Code> = Said<R> & {
  readonly status: 'True' | 'False' | 'Unknown';
  readonly message?: string;
  /** How many seconds until it is asked again, after a False or an Unknown; 30 where left out, and never less than 1. */
  readonly again?: number;
};

/** What a hook may answer at once or later; nothing writes nothing, and it is asked again. */
export type Answered<A> = A | undefined | void | Promise<A | undefined | void>;

/** A program: what it is called and what it does, to which each hook is added. */
export type Program<S extends SettingTypes> = {
  /** Calls the hook once for each event of that name, narrowed where asked. One that throws is called again, then dropped. */
  readonly on: {
    <const E extends EventName>(event: E, hook: (call: EventCall<S, E>) => unknown): void;
    <const E extends EventName>(event: E, narrowed: Narrowed<E>, hook: (call: EventCall<S, E>) => unknown): void;
  };
  /** Asks the hook for the answer to a condition, while a step waits on it. */
  readonly condition: {
    (name: string, hook: (call: ConditionCall<S>) => Answered<Answer>): void;
    <const R extends Code = Code>(
      name: string,
      says: {
        readonly states?: readonly R[];
        /**
         * Whether an answer that settled the condition, True or False, is looked at again while the step still stands on that try: every
         * 30 seconds, or after `again`. Another answer replaces it; nothing, or the same one, changes nothing.
         */
        readonly revisit?: boolean;
      },
      hook: (call: ConditionCall<S>) => Answered<Answer<NoInfer<R>>>,
    ): void;
  };
  /** Asks the hook to do a duty of a run's setup or teardown, while the run owes it. */
  readonly duty: <const R extends Code = Code>(
    name: string,
    says: { readonly phase: 'setup' | 'teardown'; readonly optional?: boolean; readonly states?: readonly R[] },
    hook: (call: DutyCall<S>) => Answered<DutyAnswer<NoInfer<R>>>,
  ) => void;
};
