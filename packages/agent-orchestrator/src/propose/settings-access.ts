/**
 * What a change of a factory's settings does to access, read from its files filled with the settings before and after, never from a list
 * of the settings that matter: each step as it loads (its fence keys, and the commands it runs), and each file, program and hire the
 * template renders differently. Each is a pair of its own, compared by itself (`accessChange`), so a mode raised in one step is never
 * hidden by a further one in another. Pure.
 */
import type { Access } from '../../contracts/proposal-access.contract.ts';
import { keysOf } from '../factory/upgrade/relied.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import { keysAccess, NO_ACCESS } from './access.ts';

/** What one step, agent, program, hire or role lets through and runs, before the change and after it. */
export type AccessPair = { readonly before: Access; readonly after: Access };

/** A template rendered with a factory's settings, by what an access is read from: its files, its programs and its hires. */
export type RenderFilled = {
  readonly entries: readonly { readonly path: string; readonly bytes: Buffer }[];
  readonly programs: ReadonlyMap<string, string>;
  readonly hires: Readonly<Record<string, string>>;
};

/**
 * A factory's files filled with its settings: each step's text, by `<workflow>/<step>`, one that does not fill left out; and the render
 * of its template, none where it has none or it does not render.
 */
export type SettingsFilled = { readonly steps: ReadonlyMap<string, string>; readonly render?: RenderFilled | undefined };

/** The step keys whose value is a command run on the machine. */
const COMMANDS = ['run', 'check', 'checks'] as const;

/** An agent's file in a rendered tree, and the holders of a tree's roles. */
const AGENT = new RegExp(`^workflows/${AGENTS_FOLDER}/([^/]+)\\.md$`);
const ROLE = /^(?:roles|rolebindings|clusterrolebindings)\//;

/** The command text of a step's key `value`: of a list of checks, each one's name and command, never its memory or its waits. */
const commandText = (value: unknown) => {
  const parts = Array.isArray(value)
    ? value.map((check: unknown) => {
        const { name, run } = (typeof check === 'object' && check !== null ? check : {}) as { name?: unknown; run?: unknown };
        return [name ?? null, run ?? null];
      })
    : (value ?? null);
  return JSON.stringify(parts);
};

/**
 * What the step `step` lets through and runs: its keys' access, and a line for each of its commands, written also where it has none, so
 * a check taken away reads as a command changed, which widens.
 */
const stepAccess = (step: string, text: string) => {
  const keys = keysOf(Buffer.from(text));
  const read = keysAccess(keys, `${step}: `);
  return {
    ...read,
    allows: [...read.allows, ...COMMANDS.map((key) => `${step}: command ${key} ${commandText(keys[key])}`)],
  } satisfies Access;
};

/** An access of the one line `line`, or none where there is none. */
const lineAccess = (line: string | undefined) =>
  line === undefined ? NO_ACCESS : ({ allows: [line], denies: [], mode: 0 } satisfies Access);

/** The pair of each name of `before` or `after` whose value differs, each side read by `read`, nothing let through where it is not. */
const pairsOf = (before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>, read: (name: string, value: string) => Access) =>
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
    keysAccess(keysOf(Buffer.from(text)), `agent ${AGENT.exec(path)?.[1] ?? path}: `),
  ),
  ...pairsOf(filesAt(before, ROLE), filesAt(after, ROLE), (path, text) => lineAccess(`role file ${path}: ${text}`)),
  ...pairsOf(before.programs, after.programs, (name, spec) => lineAccess(`program ${name}: command run ${spec}`)),
  ...pairsOf(new Map(Object.entries(before.hires)), new Map(Object.entries(after.hires)), (step, agent) =>
    lineAccess(`hire ${step} ${agent}`),
  ),
];

/**
 * The access of each step, agent, role, program and hire that `after` fills otherwise than `before`, both ways.
 * @param before The factory's files filled with the settings it holds.
 * @param after The same files filled with the settings asked.
 */
export const settingsPairs = (before: SettingsFilled, after: SettingsFilled) =>
  [
    ...pairsOf(before.steps, after.steps, stepAccess),
    ...(before.render === undefined || after.render === undefined ? [] : renderPairs(before.render, after.render)),
  ] satisfies AccessPair[];
