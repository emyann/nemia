/**
 * Who answers for a command an agent calls (`CommandClass`), said once in its entry of the table, and the refusals of a table whose classes
 * break the rules (`classBreaks`). Pure: an agent's fence is derived from the classes (`nemiaFence`), and a call's admission reads them
 * (`admissionOf`).
 */
import {
  type CommandClass,
  DRY_RUN_ALL,
  LIBRARY_ADD_WORDS,
  LIBRARY_RM_WORDS,
  PROPOSALS_APPROVE_WORDS,
  PROPOSALS_DECLINE_WORDS,
  SKILLS_DROP_WORDS,
  SKILLS_USE_WORDS,
} from 'objects';
import type { CallClassOf, ClassRead, ClassWord } from '../../contracts/call-class.contract.ts';

/** The class of a command an agent calls (`objects`' `CommandClass`, which the client reads too), said once in its entry. */
export type { CommandClass } from 'objects';

/**
 * What an agent proposes instead of writing: a factory's definitions, its rules and its instruction's words. Each row names a command,
 * the flags of it that write a definition (a shell line's, which the fence denies by name) and the fields of its request body that do
 * (`requestClassOf`), so for an agent a call that sets one is out of reach, and it proposes the objects instead (`nemia propose -f
 * <file> -n <factory>`). What else the command sets stays its own class: where its instruction is kept is asked of the person. A row
 * naming a command that is no setter puts the whole command out of reach. The person types them all as before.
 */
export const PROPOSED_INSTEAD: readonly { readonly name: string; readonly flags: readonly string[]; readonly fields: readonly string[] }[] =
  [
    {
      name: 'factory words',
      flags: ['--rules', '--clear-rules', '--instruction', '--clear-instruction'],
      fields: ['rules', 'instruction'],
    },
  ];

/** The row of `PROPOSED_INSTEAD` for the command `name`, or undefined where it has none. */
const proposedBy = (name: string) => PROPOSED_INSTEAD.find((row) => row.name === name);

/**
 * The class of `entry` for an agent: its own, less the flags it proposes instead (`PROPOSED_INSTEAD`) — those are denied by the fence —
 * and out of reach whole where its row names a command that is no setter.
 * @param entry The table's entry: its name and its own class.
 */
export function agentClassOf(entry: { readonly name: string; readonly class: CommandClass }) {
  const row = proposedBy(entry.name);
  if (row === undefined) return entry.class satisfies CommandClass;
  if (typeof entry.class === 'object' && 'sets' in entry.class)
    return { ...entry.class, setsBy: entry.class.setsBy.filter((flag) => !row.flags.includes(flag)) } satisfies CommandClass;
  return 'none' satisfies CommandClass;
}

/**
 * A command's class in the words the judgement reads it by (`ClassRead`): a plain word, a setter by what it is when it sets, or a write
 * that reads under its dry-run flag.
 * @param c The class of a command (`agentClassOf`).
 */
export const classReadOf = (c: CommandClass) =>
  (typeof c === 'string'
    ? { form: 'plain', is: c }
    : 'sets' in c
      ? { form: 'setter', sets: c.sets }
      : { form: 'dry-run' }) satisfies ClassRead;

/**
 * The class a call of a command is judged by, proved by `contracts/call-class.contract.ts`: a call that writes what an agent proposes
 * instead out of reach; else a plain class its own; a setter a read where
 * the call does not set and its `sets` where it does; a write that reads under its dry-run flag a read where the call says a dry run in
 * plain words, and asked of the person otherwise. Every reader of a class judges by it: admission from a shell line's words, the roles'
 * judgement from a request's method and query.
 * @param cls The command's class, as `classReadOf` says it.
 * @param said What the call says: whether it sets, whether it writes what an agent proposes instead (which is out of reach), whether it
 *   says a dry run, and whether its words read as the shell passes them.
 */
export const callClassOf: CallClassOf = (cls, said) => {
  if (said.proposes) return 'none';
  if (cls.form === 'plain') return cls.is;
  if (cls.form === 'setter') return said.sets ? cls.sets : 'read';
  return said.dryRun && said.plain ? 'read' : 'ask';
};

/**
 * The class of `entry` for an agent's request, judged by `callClassOf`: a request sets by any method but GET, proposes where it is no GET
 * and its body holds a field its command's row of `PROPOSED_INSTEAD` names, says a dry run by `?dryRun=All`, and is always plain, its
 * query decoded. A standing token and the api's roles judge by it.
 * @param entry The table's entry: its name and its own class.
 * @param request The request: its HTTP method, its decoded query and its decoded body, where it has them.
 */
export function requestClassOf(
  entry: { readonly name: string; readonly class: CommandClass },
  request: { readonly method: string; readonly query?: unknown; readonly payload?: unknown },
) {
  const { method, query, payload } = request;
  const dryRun = typeof query === 'object' && query !== null && (query as { readonly dryRun?: unknown }).dryRun === DRY_RUN_ALL;
  const fields = proposedBy(entry.name)?.fields ?? [];
  const proposes = method !== 'GET' && typeof payload === 'object' && payload !== null && fields.some((field) => field in payload);
  return callClassOf(classReadOf(agentClassOf(entry)), { sets: method !== 'GET', proposes, dryRun, plain: true }) satisfies ClassWord;
}

/**
 * Whether the person keeps a call of this class: asked of them first (`ask`), or out of an agent's reach (`none`). The api refuses it
 * unless a role grants it, at every access mode.
 * @param c The class of the call, as `requestClassOf` says it.
 */
export const heldBy = (c: ClassWord) => c === 'ask' || c === 'none';

/**
 * The client's own verbs (`apps/cli`), which no entry of the table serves, as an agent's fence reads them: a proposal made or undone, and
 * a proposal approved or declined, classed by their words — each an act, which the api judges by who calls (`proposalApproval`, and a
 * decline by its roles); the
 * server's upgrade (`server upgrade`), asked of the person, which the allow of `nemia server`, a read, would reach unasked without its
 * own rule; and the library's writes (`library add`, `library rm`), classed by their words: no entry of the table serves them, so
 * no class would be read for them without these rows.
 */
export const CLIENT_CLASSES: readonly { readonly name: string; readonly class: CommandClass }[] = [
  { name: 'propose', class: 'act' },
  { name: PROPOSALS_APPROVE_WORDS.name, class: PROPOSALS_APPROVE_WORDS.class },
  { name: PROPOSALS_DECLINE_WORDS.name, class: PROPOSALS_DECLINE_WORDS.class },
  { name: 'server upgrade', class: 'ask' },
  { name: LIBRARY_ADD_WORDS.name, class: LIBRARY_ADD_WORDS.class },
  { name: LIBRARY_RM_WORDS.name, class: LIBRARY_RM_WORDS.class },
  { name: SKILLS_USE_WORDS.name, class: SKILLS_USE_WORDS.class },
  { name: SKILLS_DROP_WORDS.name, class: SKILLS_DROP_WORDS.class },
];

/** An entry as `classBreaks` reads it: its name, whether it writes, its class, whether it is asked every time and its spec's flags. */
type Classed = {
  readonly name: string;
  readonly writes: boolean;
  readonly class: CommandClass;
  readonly asksAlways?: true;
  readonly spec?: { readonly flags: readonly { readonly flag: string; readonly only?: { readonly side: 'cli' | 'api' } }[] };
};

/** Whether `c` is the form of a write that reads under its dry-run flag. */
const readsUnderDryRun = (c: CommandClass) => typeof c === 'object' && 'readsUnder' in c;

/** The class a rule on a command's name gives every command it extends: an ask or an allow on `<name>:*`. */
const covers = (c: CommandClass) => c === 'answer' || c === 'ask';

/** The command whose writes are the person's confirmed list for `auto`, which a prompt's allow must never reach. */
const ALWAYS_ASKED_UNDER = 'policy';

/**
 * Where an entry's `asksAlways` breaks the rules: given a class other than `ask`, where it asks nothing a prompt's allow could reach;
 * left out of an `ask` write under `nemia policy`, which writes the person's confirmed list.
 */
function askedBreaks(c: Classed) {
  if (c.asksAlways && c.class !== 'ask' && !readsUnderDryRun(c.class))
    return [`${c.name} asks always and is classed ${JSON.stringify(c.class)}: asksAlways is a prompt's, so class it 'ask' or drop it`];
  if (!c.asksAlways && c.class === 'ask' && c.name.startsWith(`${ALWAYS_ASKED_UNDER} `))
    return [`${c.name} writes the person's rules for auto and is not asked always: give it asksAlways, so no allow at a prompt reaches it`];
  return [];
}

/**
 * Where a write that reads under its dry-run flag `flag` breaks the rules: it is asked every time without the flag (`asksAlways`, which the
 * fence's whole allow of the form leans on, the admit hook asking each call that is no dry run), and its spec takes the flag.
 */
function dryRunBreaks(c: Classed, flag: string) {
  const breaks: string[] = [];
  if (!c.asksAlways)
    breaks.push(
      `${c.name} reads under ${flag} and is not asked always: give it asksAlways, since the fence allows it whole and admission asks each call that is no dry run`,
    );
  if (!(c.spec?.flags ?? []).some((f) => f.flag === flag))
    breaks.push(`${c.name} reads under ${flag}, which its spec does not take: add the flag to its spec`);
  return breaks;
}

/**
 * Where one entry's class breaks the rules: a read classed as a write, a write classed as a read, a flag a bare read leaves
 * out, and its `asksAlways` (`askedBreaks`).
 */
function ownBreaks(c: Classed) {
  const asked = askedBreaks(c);
  if (asked.length) return asked;
  if (!c.writes && c.class !== 'read') return [`${c.name} writes nothing and is classed ${JSON.stringify(c.class)}: class it 'read'`];
  if (c.writes && c.class === 'read') return [`${c.name} writes and is classed 'read': class it as the write it is`];
  if (typeof c.class !== 'object') return [];
  if ('readsUnder' in c.class) return dryRunBreaks(c, c.class.readsUnder);
  const said = [...c.class.setsBy, ...(c.class.readsBy ?? [])];
  return (c.spec?.flags ?? [])
    .filter((f) => f.only?.side !== 'api' && !said.includes(f.flag))
    .map((f) => `${c.name}'s ${f.flag} is in neither its setsBy nor its readsBy: say whether it sets or reads`);
}

/**
 * Where a table's classes break the rules, a sentence each: a command that writes nothing classed other than a
 * read, and one that writes classed a read; a flag of a command that reads bare in neither its `setsBy` nor its `readsBy`, which would run
 * unasked whatever it does; an `asksAlways` on a class but `ask`, or left out of a write of the person's rules for auto; and a name
 * that extends an `answer` or an `ask` name by a word (`approve now` under `approve`) in another class, whose own class the rule on
 * the shorter name would override.
 * @param table The table's entries, each with whether it writes, its class, its `asksAlways` and its spec's flags.
 */
export function classBreaks(table: readonly Classed[]) {
  const breaks = table.flatMap(ownBreaks);
  for (const c of table) {
    const under = table.find((o) => covers(o.class) && c.name.startsWith(`${o.name} `) && o.class !== c.class);
    if (under !== undefined)
      breaks.push(
        `${c.name} is classed ${JSON.stringify(c.class)} under ${under.name}, classed ${JSON.stringify(under.class)}, whose rule covers it: rename it, or class it ${JSON.stringify(under.class)}`,
      );
  }
  return breaks;
}
