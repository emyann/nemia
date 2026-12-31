/**
 * The builder a program is written with: what is said to it is kept, and nothing runs. The build reads its declaration off it
 * (`declaration.ts`) and the bundle's last line runs it (`run.ts`).
 */
import type {
  Answer,
  Answered,
  Code,
  ConditionCall,
  DutyAnswer,
  DutyCall,
  EventCall,
  EventName,
  Narrowed,
  Program,
  SettingTypes,
  Variables,
} from './types.ts';

/** A hook on an event, and what it is narrowed to. */
export type EventHook = {
  readonly event: EventName;
  readonly narrowed: Narrowed;
  readonly hook: (call: EventCall<SettingTypes, EventName>) => unknown;
};

/** The hook that answers a condition of a step, the states it says (undefined where it declares none), and whether it looks again. */
export type ConditionHook = {
  readonly name: string;
  readonly states: readonly Code[] | undefined;
  readonly revisit: boolean;
  readonly hook: (call: ConditionCall<SettingTypes>) => Answered<Answer>;
};

/** The hook that does a duty of a run. */
export type DutyHook = {
  readonly name: string;
  readonly phase: 'setup' | 'teardown';
  readonly optional: boolean;
  readonly states: readonly Code[] | undefined;
  readonly hook: (call: DutyCall<SettingTypes>) => Answered<DutyAnswer>;
};

/** All that was said to a program. */
export type Said = {
  readonly name: string;
  readonly description: string;
  readonly shared: boolean;
  readonly settings: SettingTypes;
  readonly env: Variables;
  readonly events: readonly EventHook[];
  readonly conditions: readonly ConditionHook[];
  readonly duties: readonly DutyHook[];
};

/** Where a program keeps what was said to it: a symbol every copy of the package shares, since the bundle may hold two. */
const SAID = Symbol.for('@nemia/sdk said');

/** A name as Nemia takes one for a program or a condition. */
const NAME = /^[a-z][a-z0-9-]*$/;

/** Refuses `name` where it is no name of a `what`. */
const named = (what: string, name: string) => {
  if (!NAME.test(name))
    throw new TypeError(
      `${JSON.stringify(name)} is no name of a ${what}: write lower-case letters, digits and dashes, opening on a letter`,
    );
};

/**
 * A new program. Add its hooks, then export it as the file's default.
 * @param says What it is called, what it does in a sentence, whether factories share it, the settings of the factory it reads, each
 * with its type, and the variables it is given.
 */
export function program<const S extends SettingTypes = Readonly<Record<never, never>>>(says: {
  readonly name: string;
  readonly description: string;
  /**
   * Whether one process serves every factory whose program is the same, each call with its own settings, state folder and log. A hook keeps
   * nothing of one factory where another's reads it. Each factory runs its own where left out.
   */
  readonly shared?: boolean;
  readonly settings?: S;
  /**
   * The variables its process is given, each a text or a key of one of the factory's Secrets. It starts once every key has a value. A
   * shared program names no Secret.
   */
  readonly env?: Variables;
}) {
  named('program', says.name);
  const events: EventHook[] = [];
  const conditions: ConditionHook[] = [];
  const duties: DutyHook[] = [];
  const answers = (name: string) => {
    named('condition', name);
    if ([...conditions, ...duties].some((one) => one.name === name))
      throw new TypeError(`${name} has a hook already in the program ${says.name}: a condition or a duty is answered by one`);
  };
  const made = {
    on: (event: EventName, ...rest: readonly [Narrowed, EventHook['hook']] | readonly [EventHook['hook']]) => {
      const [narrowed, hook] = rest.length === 1 ? [{}, rest[0]] : rest;
      events.push({ event, narrowed, hook });
    },
    condition: (name: string, ...rest: readonly [Partial<ConditionHook>, ConditionHook['hook']] | readonly [ConditionHook['hook']]) => {
      answers(name);
      const [says, hook] = rest.length === 1 ? [{}, rest[0]] : rest;
      conditions.push({ name, states: says.states, revisit: says.revisit ?? false, hook });
    },
    duty: (name: string, asked: Pick<DutyHook, 'phase'> & Partial<DutyHook>, hook: DutyHook['hook']) => {
      answers(name);
      duties.push({ name, phase: asked.phase, optional: asked.optional ?? false, states: asked.states, hook });
    },
    [SAID]: {
      name: says.name,
      description: says.description,
      shared: says.shared ?? false,
      settings: says.settings ?? {},
      env: says.env ?? {},
      events,
      conditions,
      duties,
    } satisfies Said,
  };
  return made as unknown as Program<S>;
}

/**
 * All that was said to a program, or undefined where the value is none.
 * @param value What a file exports as its default.
 */
export const saidOf = (value: unknown) =>
  typeof value === 'object' && value !== null && SAID in value ? (value[SAID] as Said) : undefined;
