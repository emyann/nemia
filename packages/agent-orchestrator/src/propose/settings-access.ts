/**
 * What a change of a factory's settings does to access, read from its files filled with the settings before and after, never from a list
 * of the settings that matter: each step as it loads (its fence, what it passes its harness, the folders it writes and the commands it
 * runs), the check and fixes of each machine need a workflow's page declares, and each file, program and hire the template renders
 * differently. Each is a pair of its own, compared by itself (`accessChange`), so a mode raised in one step is never hidden by a further
 * one in another. Pure.
 */
import type { NeedFix } from 'objects';
import type { Access } from '../../contracts/proposal-access.contract.ts';
import { namesIn } from '../factory/servers/index.ts';
import { keysOf } from '../factory/upgrade/index.ts';
import { FORMER_KEYS, isHarnessBlock } from '../former/former.ts';
import { keyValueRead, programLines } from '../secret/index.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import { isMap } from '../template/index.ts';
import { keysAccess, NO_ACCESS, secretsAccess } from './access.ts';
import { fenceRead } from './workflow-spec.ts';

/** What one step, agent, program, hire or role lets through and runs, before the change and after it. */
export type AccessPair = { readonly before: Access; readonly after: Access };

/** A template rendered with a factory's settings, by what an access is read from: its files, its programs and its hires. */
export type RenderFilled = {
  readonly entries: readonly { readonly path: string; readonly bytes: Buffer }[];
  readonly programs: ReadonlyMap<string, string>;
  readonly hires: Readonly<Record<string, string>>;
};

/** The commands of a machine need: the one that checks it, and its fixes'. */
export type NeedCommands = { readonly check: string; readonly fixes?: readonly { readonly command: string; readonly kind?: string }[] };

/**
 * A factory's files filled with its settings: each step's text, by `<workflow>/<step>`, one that does not fill left out; the commands of
 * each machine need, by `<workflow>/<need>`; and the render of its template, none where it has none or it does not render.
 */
export type SettingsFilled = {
  readonly steps: ReadonlyMap<string, string>;
  readonly needs?: ReadonlyMap<string, NeedCommands>;
  readonly render?: RenderFilled | undefined;
};

/** The step keys whose value is a command run on the machine, a condition's `route:` among them where it is a script. */
const COMMANDS = ['run', 'check', 'checks', 'route'] as const;

/** An agent's file in a rendered tree, and the holders of a tree's roles. */
const AGENT = new RegExp(`^workflows/${AGENTS_FOLDER}/([^/]+)\\.md$`);
const ROLE = /^(?:roles|rolebindings|clusterrolebindings)\//;

/** Whether a check's `enabled:` leaves it on: not written, or true. */
const leftOn = (enabled: unknown) => enabled === undefined || enabled === null || enabled === true || enabled === 'true';

/**
 * The command text of a step's `key`: of a list of checks, each one's name, command and variables, the condition it waits on in a
 * command's place, and what turns it off, never its memory or its waits on other checks; of a condition's `route:`, its script. `null`
 * where the key holds no command. A spec keeps both as text, read here.
 */
const commandText = (key: (typeof COMMANDS)[number], value: unknown) => {
  const read = key === 'checks' || key === 'route' ? (keyValueRead(key, value) ?? value) : value;
  if (key === 'route') return JSON.stringify(isMap(read) ? (read.script ?? null) : null);
  const parts = Array.isArray(read)
    ? read.map((check: unknown) => {
        const { name, run, condition, env, enabled } = isMap(check) ? check : {};
        return [
          name ?? null,
          run ?? null,
          ...(condition === undefined ? [] : [{ condition }]),
          ...(leftOn(enabled) ? [] : [`enabled ${JSON.stringify(enabled)}`]),
          ...(env === undefined ? [] : [env]),
        ];
      })
    : (read ?? null);
  return JSON.stringify(parts);
};

/**
 * A line for each command of the step `step`, its text whole so that two are compared by it.
 * @param step The step, as each line is led by it.
 * @param keys The step's keys, as its frontmatter or a spec holds them.
 * @param all Whether a key that holds no command has its line too, so that a command taken away reads as one changed.
 */
export const commandLines = (step: string, keys: Readonly<Record<string, unknown>>, all: boolean) =>
  COMMANDS.flatMap((key) => {
    const text = commandText(key, keys[key]);
    return all || text !== 'null' ? [`${step}: command ${key} ${text}`] : [];
  });

/**
 * What the `keys` of a step or an agent let through: its fence, read out of its harness's block and under a key's former name, as the
 * loader reads it, and a line for the variables and one for the flags its session is passed, its own `env:` among them, written also where
 * it passes none. What either does is the process's own, so any change of one widens.
 */
const fileAccess = (keys: Readonly<Record<string, unknown>>, at: string) => {
  const entries = Object.entries(keys).map(([key, value]) => [FORMER_KEYS[key] ?? key, value] as const);
  const blocks = entries.flatMap(([key, value]) => (isHarnessBlock(key) && isMap(value) ? [value] : []));
  const fences = entries.map(([key, value]) => [key, isHarnessBlock(key) && isMap(value) ? { fence: value.fence } : value] as const);
  const read = keysAccess(fenceRead(Object.fromEntries(fences)), `${at}: `);
  const passes = ['env', 'options'].map(
    (key) =>
      `${at}: passes ${key} ${JSON.stringify([...blocks.map((block) => block[key]), key === 'env' ? keys.env : null].filter(Boolean))}`,
  );
  return { ...read, allows: [...read.allows, ...passes] } satisfies Access;
};

/**
 * What the step `step` lets through and runs: its file's access, each key of a Secret it or a check of it is given, the folders of the
 * factory it writes, and a line for each of its
 * commands, written also where it has none, so a check taken away reads as a command changed, which widens.
 */
const stepAccess = (step: string, text: string) => {
  const keys = keysOf(Buffer.from(text));
  const read = fileAccess(keys, step);
  return {
    ...read,
    allows: [
      ...read.allows,
      ...secretsAccess(step, keys).allows,
      ...namesIn(keys.writable).map((folder) => `${step}: writable ${folder}`),
      ...commandLines(step, keys, true),
    ],
  } satisfies Access;
};

/**
 * An access of one line.
 * @param line The line, as `widenedLines` reads it.
 */
export const lineAccess = (line: string) => ({ allows: [line], denies: [], mode: 0 }) satisfies Access;

/** The kind of a fix that says none, as objects' `NeedFix` reads it. */
const FIX_KIND: NonNullable<NeedFix['kind']> = 'puts';

/**
 * The commands a machine need runs: a line for its check, and one for each of its fixes with its kind, which says who runs it.
 * @param need The need, as each line is led by it.
 */
export const needAccess = (need: string, { check, fixes = [] }: NeedCommands) =>
  ({
    allows: [
      `need ${need}: command check ${check}`,
      ...fixes.map(({ command, kind = FIX_KIND }) => `need ${need}: command fix ${kind} ${command}`),
    ],
    denies: [],
    mode: 0,
  }) satisfies Access;

/** What a program lets through: its spec, whose command it runs, and a line for each key of a Secret it is given. */
const programAccess = (name: string, spec: string) =>
  ({
    allows: [`program ${name}: command run ${spec}`, ...programLines(new Map([[name, spec]]))],
    denies: [],
    mode: 0,
  }) satisfies Access;

/** The pair of each name of `before` or `after` whose value differs, each side read by `read`, nothing let through where it is not. */
const pairsOf = <V>(before: ReadonlyMap<string, V>, after: ReadonlyMap<string, V>, read: (name: string, value: V) => Access) =>
  [...new Set([...before.keys(), ...after.keys()])].flatMap((name) => {
    const [was, is] = [before.get(name), after.get(name)];
    if (was === is) return [];
    return [
      {
        before: was === undefined ? NO_ACCESS : read(name, was),
        after: is === undefined ? NO_ACCESS : read(name, is),
      } satisfies AccessPair,
    ];
  });

/** The text of each file of `render` whose path `at` reads. */
const filesAt = (render: RenderFilled, at: RegExp) =>
  new Map(render.entries.filter((entry) => at.test(entry.path)).map((entry) => [entry.path, entry.bytes.toString('utf8')]));

/** The pairs of what two renders of one template differ in: an agent's keys, a role's file, a program's spec and a hire. */
const renderPairs = (before: RenderFilled, after: RenderFilled) => [
  ...pairsOf(filesAt(before, AGENT), filesAt(after, AGENT), (path, text) =>
    fileAccess(keysOf(Buffer.from(text)), `agent ${AGENT.exec(path)?.[1] ?? path}`),
  ),
  ...pairsOf(filesAt(before, ROLE), filesAt(after, ROLE), (path, text) => lineAccess(`role file ${path}: ${text}`)),
  ...pairsOf(before.programs, after.programs, programAccess),
  ...pairsOf(new Map(Object.entries(before.hires)), new Map(Object.entries(after.hires)), (step, agent) =>
    lineAccess(`hire ${step} ${agent}`),
  ),
];

/** The render of a template that did not render: nothing let through, so all that a change brings back is said. */
const NOTHING_RENDERED: RenderFilled = { entries: [], programs: new Map(), hires: {} };

/**
 * The access of each step, machine need, agent, role, program and hire that `after` fills otherwise than `before`, both ways: all of
 * the render after where there was none before, and none of the render before where there is none after.
 * @param before The factory's files filled with the settings it holds.
 * @param after The same files filled with the settings asked.
 */
export const settingsPairs = (before: SettingsFilled, after: SettingsFilled) =>
  [
    ...pairsOf(before.steps, after.steps, stepAccess),
    ...pairsOf(before.needs ?? new Map<string, NeedCommands>(), after.needs ?? new Map<string, NeedCommands>(), needAccess),
    ...(after.render === undefined ? [] : renderPairs(before.render ?? NOTHING_RENDERED, after.render)),
  ] satisfies AccessPair[];
