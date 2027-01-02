/**
 * Whether a change widens access (`contracts/proposal-access.contract.ts`): an allow gained, a deny lost or a mode that reaches further
 * widens; else an allow lost, a deny gained or a mode that reaches less narrows. Rules are compared as written. Pure.
 */
import { fenceReach } from 'agent-runtime/vocabulary';
import type { Access, AccessChangeOf, AccessTogetherOf, WidenedByOf } from '../../contracts/proposal-access.contract.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { isLocalWritten, localServerLine } from '../factory/local-servers/index.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { secretsNamed, stepUses, useLine } from '../secret/index.ts';
import { FENCE_KEYS } from '../workflow/index.ts';
import { rulesOfSettings } from '../rules/rules.ts';
import { HOME_SETTINGS } from '../factory/home/home.ts';

/** A step's fence keys this reads, by the layer's own list (`FENCE_KEYS`): its allows, its denies and its permission mode. */
const [, ALLOWS, DENIES, MODE] = FENCE_KEYS;

/** Whether `after` holds a rule `before` does not. */
const gained = (before: readonly string[], after: readonly string[]) => after.some((rule) => !before.includes(rule));

/**
 * Whether going from `before` to `after` widens access, narrows it, or leaves it the same; widening is judged first, so a
 * change that does both widens. An object removed (`after` null) never widens: what it let through goes with it.
 * @param before The object's access before the change; `NO_ACCESS` where it was not there.
 * @param after The object's access after the change; null where it is no longer there.
 */
export const accessChange: AccessChangeOf = (before, after) => {
  if (after === null) return before.allows.length > 0 || before.mode > 0 ? 'narrows' : 'same';
  if (gained(before.allows, after.allows) || gained(after.denies, before.denies) || after.mode > before.mode) return 'widens';
  if (gained(after.allows, before.allows) || gained(before.denies, after.denies) || after.mode < before.mode) return 'narrows';
  return 'same';
};

/**
 * What several changes made together do to access: they widen where one widens, else narrow where one narrows, else leave it the same.
 * @param changes What each change does by itself (`accessChange`).
 */
export const accessTogether: AccessTogetherOf = (changes) => {
  if (changes.includes('widens')) return 'widens';
  return changes.includes('narrows') ? 'narrows' : 'same';
};

/**
 * One line for each way going from `before` to `after` widens access: each allow gained, each deny lost, and a mode that reaches
 * further; none for an object removed (`after` null).
 * @param before The object's access before the change.
 * @param after The object's access after the change; null where it is no longer there.
 */
export const widenedBy: WidenedByOf = (before, after) => {
  if (after === null) return [];
  return [
    ...after.allows.filter((rule) => !before.allows.includes(rule)),
    ...before.denies.filter((rule) => !after.denies.includes(rule)),
    ...(after.mode > before.mode ? ['a permission mode that reaches further'] : []),
  ];
};

/**
 * The lines of `widenedBy` as a person reads them: a lost deny, which `accessOf` wrote as `<step>: deny <rule>` or `deny <rule>`, said as
 * `<step>: no longer denies <rule>`; a command that changed, which `settingsPairs` wrote whole to compare it, by whose it is and which,
 * its text left to the diff; what it passes its harness and a role's file the same; each allow as it was written, a server's line above
 * all, whose arguments and environment are a stranger's text and may hold the words of any other line, and a script's, whose name is the
 * proposer's. Not part of the
 * contract, which counts the lines and says nothing of their words.
 * @param before The object's access before the change.
 * @param after The object's access after the change; null where it is no longer there.
 */
export const widenedLines = (before: Access, after: Access | null) =>
  widenedBy(before, after).map((line) => {
    if (line.startsWith('server ') || line.startsWith('script ')) return line;
    return line
      .replace(/^((?:[^:]*: )?)deny /, '$1no longer denies ')
      .replace(/^([^:]*: )command (\S+) [\s\S]*$/, '$1its $2 command changes')
      .replace(/^([^:]*: )passes (\S+) [\s\S]*$/, '$1changes its $2')
      .replace(/^(role file [^:]*): [\s\S]*$/, '$1 changes')
      .replace(/^(home [^:]*: )ask /, '$1no longer asks before ')
      .replace(/^(home [^:]*: )hook (\S+) [\s\S]*$/, '$1no longer runs its $2 hook')
      .replace(/^(home [^:]*: )skill off /, '$1no longer turns off the skill ')
      .replace(/^(home [^:]*: )mode /, '$1no longer sets the permission mode ');
  });

/** An object's access where it is not there: nothing let through, nothing refused, the lowest mode. */
export const NO_ACCESS: Access = { allows: [], denies: [], mode: 0 };

/**
 * How far each permission mode reaches, as the runtime ranks the default harness's modes (`fenceReach`), one above it so that a mode
 * named reaches further than an object that is not there (`NO_ACCESS`). A mode the runtime does not rank ranks above them all, so a word
 * the reader does not know reads as widening, and the person is asked; so does every mode, should the runtime rank none.
 */
const REACH = fenceReach(DEFAULT_HARNESS);

/** The ranks of the modes, each one above the runtime's. */
const MODE_RANKS: Readonly<Record<string, number>> = Object.fromEntries(
  Object.entries(REACH?.rank ?? {}).map(([mode, rank]) => [mode, rank + 1]),
);

/** The rank of a mode no rank names: above the widest. */
const UNKNOWN_MODE = Math.max(0, ...Object.values(MODE_RANKS)) + 1;

/**
 * The rank of the mode `mode` names: the runtime's given mode's where none is named.
 * @param mode The permission mode as written; undefined, null or empty where none is named.
 */
const modeRank = (mode: unknown) => {
  const named = mode === undefined || mode === null || mode === '' ? REACH?.given : mode;
  return typeof named === 'string' ? (MODE_RANKS[named] ?? UNKNOWN_MODE) : UNKNOWN_MODE;
};

/**
 * A list of rules as a line writes them, `Read, Bash(git diff *)`, split at the commas outside parentheses; a list given as is.
 * @param value A line of rules, or a list of them; anything else holds none.
 */
function rulesIn(value: unknown) {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string').map((v) => v.trim());
  if (typeof value !== 'string') return [];
  const out: string[] = [];
  let depth = 0;
  let word = '';
  for (const c of value) {
    if (c === '(') depth++;
    if (c === ')') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0) {
      out.push(word);
      word = '';
    } else word += c;
  }
  out.push(word);
  return out.map((w) => w.trim()).filter((w) => w !== '');
}

/** The keys of a step or an agent, read as a record. */
const recordOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/**
 * What one set of keys lets through and refuses: its tools, allows, servers, sandbox and agent; its denials; its mode.
 * @param keys The keys of a step or an agent, as its frontmatter reads.
 * @param at What each rule is led by: the step or the agent it is of, or nothing.
 */
export const keysAccess = (keys: Readonly<Record<string, unknown>>, at: string) => ({
  allows: [
    ...rulesIn(keys[ALLOWS]).map((r) => `${at}allow ${r}`),
    ...rulesIn(keys.tools).map((r) => `${at}tool ${r}`),
    ...rulesIn(keys.mcp).map((r) => `${at}server ${r}`),
    ...(typeof keys.sandbox === 'string' && keys.sandbox !== '' ? [`${at}sandbox ${keys.sandbox}`] : []),
    ...(typeof keys.agent === 'string' && keys.agent !== '' ? [`${at}agent ${keys.agent}`] : []),
  ],
  denies: rulesIn(keys[DENIES]).map((r) => `${at}deny ${r}`),
  mode: modeRank(keys[MODE]),
});

/** The line of the server `name`: a remote one's transport and url, or all a local one runs (`localServerLine`). */
const serverLine = (name: string, server: Readonly<Record<string, unknown>>) => {
  if (isLocalWritten(server)) return localServerLine(name, server);
  const said = (value: unknown, otherwise: string) => (typeof value === 'string' ? value : otherwise);
  return `server ${name} ${said(server.type, 'http')} ${said(server.url, '')}`;
};

/**
 * The lines of the server `name`: its own (`serverLine`), then one for each key of a Secret it is given, so a person reads each apart. A
 * header's says the address its value is sent to, so an address that changes lists it again.
 */
const serverLines = (name: string, server: Readonly<Record<string, unknown>>) => [
  serverLine(name, server),
  ...secretsNamed(server.env).map((named) => `server ${name}: secret ${named.name}/${named.key} as ${named.as}`),
  ...secretsNamed(server.headers).map(
    (named) => `server ${name}: secret ${named.name}/${named.key} as the header ${named.as}, sent to ${String(server.url)}`,
  ),
];

/**
 * A line for each key of a Secret the step `step` is given and each its checks are (`stepUses`), as a person approves it.
 * @param step The step, as each line is led by it.
 * @param keys The step's keys, as its frontmatter or a spec holds them.
 */
export const secretsAccess = (step: string, keys: Readonly<Record<string, unknown>>) =>
  ({ allows: stepUses(step, keys).map((use) => useLine(step, use)), denies: [], mode: 0 }) satisfies Access;

/** Accesses joined: every rule of each, and the furthest mode. */
const joined = (all: readonly Access[]) => ({
  allows: all.flatMap((a) => a.allows),
  denies: all.flatMap((a) => a.denies),
  mode: all.reduce((m, a) => Math.max(m, a.mode), 0),
});

/** What the JSON `text` reads as, by the YAML reader, which reads JSON too; undefined where it does not read. */
const jsonOf = (text: unknown) => {
  try {
    return frontmatterValues(String(text));
  } catch {
    return undefined;
  }
};

/**
 * What a file of a home nobody owns lets through and refuses in the sessions that start there: a settings file's rules, each ask held
 * beside its denies since a call it asked before goes through without it, its hooks, which may refuse one, the permission mode it sets,
 * but the widest, which holds nothing back, and each skill it turns off, which a step is offered once nothing does; nothing for any other
 * file.
 */
const homeFileAccess = (file: string, text: unknown) => {
  const settings = HOME_SETTINGS.includes(file) ? jsonOf(text) : undefined;
  if (settings === undefined) return NO_ACCESS;
  const { rules } = rulesOfSettings(settings, file);
  const said = (effects: readonly string[]) =>
    rules.flatMap((r) => (effects.includes(r.effect) ? [`home ${file}: ${r.effect} ${r.rule}`] : []));
  const hooks = Object.entries(recordOf(recordOf(settings).hooks)).map(
    ([event, held]) => `home ${file}: hook ${event} ${JSON.stringify(held)}`,
  );
  const off = Object.entries(recordOf(recordOf(settings).skillOverrides)).flatMap(([skill, word]) =>
    word === 'off' ? [`home ${file}: skill off ${skill}`] : [],
  );
  const set = recordOf(recordOf(settings).permissions).defaultMode;
  const mode = typeof set === 'string' && modeRank(set) !== UNKNOWN_MODE - 1 ? [`home ${file}: mode ${set}`] : [];
  return { allows: said(['allow']), denies: [...said(['deny', 'ask']), ...hooks, ...mode, ...off], mode: 0 } satisfies Access;
};

/**
 * The access of an object of `kind` whose spec is `spec`, as `accessChange` compares it: an Agent's keys; a Workflow's nodes' keys, each
 * rule led by its step, and each key of a Secret a step or a check is given, its commands and scripts read by `workflowPairs`, which
 * compares both sides; a Hire's agent in its step; an McpServer's address and each
 * key of a Secret it is given; a Factory's attached workflows, and the rules of its home's settings file nobody
 * owns; a Role's rules, each verb on each resource; a RoleBinding's subjects,
 * each with the end of its hold. A Skill of the home, every step being
 * offered it; one of the factory's files lets nothing through of its own. A spec absent (an object not there) is `NO_ACCESS`. Pure.
 * @param kind The object's kind: Agent, Workflow, Hire, McpServer, Factory, Role, RoleBinding or Skill; any other lets nothing through.
 * @param name The object's name, which an McpServer's rule carries.
 * @param spec The object's spec; undefined or null where the object is not there.
 */
export function accessOf(kind: string, name: string, spec: unknown) {
  if (spec === undefined || spec === null) return NO_ACCESS;
  const s = recordOf(spec);
  switch (kind) {
    case 'Agent':
      return keysAccess(recordOf(s.keys), '');
    case 'Workflow': {
      const steps = Array.isArray(s.nodes) ? s.nodes.map(recordOf) : [];
      return joined(
        steps.flatMap((step) => {
          const [at, keys] = [String(step.name), recordOf(step.keys)];
          return [keysAccess(keys, `${at}: `), secretsAccess(at, keys)];
        }),
      );
    }
    case 'Hire':
      return {
        allows: typeof s.agent === 'string' ? [`hire ${String(s.workflow)}/${String(s.step)} ${s.agent}`] : [],
        denies: [],
        mode: 0,
      };
    case 'McpServer':
      return { allows: serverLines(name, s), denies: [], mode: 0 };
    case 'LibraryAdd':
      return s.kind === 'McpServer' ? { allows: serverLines(String(s.name), recordOf(s.server)), denies: [], mode: 0 } : NO_ACCESS;
    case 'Role':
      return {
        allows: (Array.isArray(s.rules) ? s.rules.map(recordOf) : []).flatMap((rule) =>
          rulesIn(rule.resources).flatMap((resource) =>
            rulesIn(rule.verbs).map(
              (verb) =>
                `role ${resource} ${verb}${rulesIn(rule.resourceNames).length > 0 ? ` of ${rulesIn(rule.resourceNames).join('|')}` : ''}${rule.ownRun === true ? ' own-run' : ''}`,
            ),
          ),
        ),
        denies: [],
        mode: 0,
      };
    case 'RoleBinding': {
      const ref = recordOf(s.roleRef);
      return {
        allows: (Array.isArray(s.subjects) ? s.subjects.map(recordOf) : []).map(
          (subject) =>
            `bind ${String(ref.kind)}/${String(ref.name)} ${String(subject.kind)}/${typeof subject.namespace === 'string' ? subject.namespace : '*'}/${String(subject.name)}${typeof subject.expiresAt === 'string' ? ` until ${subject.expiresAt}` : ''}`,
        ),
        denies: [],
        mode: 0,
      };
    }
    case 'Factory':
      return joined([
        { allows: rulesIn(s.workflows).map((w) => `workflow ${w}`), denies: [], mode: 0 },
        ...Object.entries(recordOf(s.homeFiles)).map(([file, text]) => homeFileAccess(file, text)),
      ]);
    case 'Skill':
      return s.storedIn === 'home' ? { allows: [`skill ${name}: every step is offered it`], denies: [], mode: 0 } : NO_ACCESS;
    default:
      return NO_ACCESS;
  }
}
