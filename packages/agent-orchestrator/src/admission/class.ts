/**
 * Who answers for a command an agent calls (`CommandClass`), said once in its entry of the table, and the refusals of a table whose classes
 * break the rules (`classBreaks`). Pure: an agent's fence is derived from the classes (`nemiaFence`), and a call's admission reads them
 * (`admissionOf`).
 */
import { type CommandClass, DRY_RUN_ALL, LIBRARY_ADD_WORDS, LIBRARY_RM_WORDS } from 'objects';
import type { CallClassOf, ClassRead, ClassWord } from '../../contracts/call-class.contract.ts';

/** The class of a command an agent calls (`objects`' `CommandClass`, which the client reads too), said once in its entry. */
export type { CommandClass } from 'objects';

/**
 * The commands that write a factory's definitions — its rules and instruction — which an agent never types: it proposes the objects
 * instead (`nemia propose -f <file> -n <factory>`), so for an agent each is out of reach, a setter's sets among them (`agentClassOf`). A
 * form that is no entry's whole name but a command's first word with more (`proposedForms`) is denied by its own rule. The person types
 * them all as before.
 */
export const PROPOSED_INSTEAD: readonly string[] = ['factory rules', 'factory instruct'];

/**
 * The class of `entry` for an agent: out of reach where it writes a factory's definitions (`PROPOSED_INSTEAD`), else its own.
 * @param entry The table's entry: its name and its own class.
 */
export function agentClassOf(entry: { readonly name: string; readonly class: CommandClass }) {
  if (!PROPOSED_INSTEAD.includes(entry.name)) return entry.class satisfies CommandClass;
  return (typeof entry.class === 'object' && 'sets' in entry.class ? { ...entry.class, sets: 'none' } : 'none') satisfies CommandClass;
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
 * The class a call of a command is judged by, proved by `contracts/call-class.contract.ts`: a plain class its own; a setter a read where
 * the call does not set and its `sets` where it does; a write that reads under its dry-run flag a read where the call says a dry run in
 * plain words, and asked of the person otherwise. Every reader of a class judges by it: admission from a shell line's words, both floors
 * from a request's method and query.
 * @param cls The command's class, as `classReadOf` says it.
 * @param said What the call says: whether it sets, whether it says a dry run, and whether its words read as the shell passes them.
 */
export const callClassOf: CallClassOf = (cls, said) => {
  if (cls.form === 'plain') return cls.is;
  if (cls.form === 'setter') return said.sets ? cls.sets : 'read';
  return said.dryRun && said.plain ? 'read' : 'ask';
};

/**
 * The class of `entry` for an agent's request by `method` and `query`, judged by `callClassOf`: a request sets by any method but GET, says
 * a dry run by `?dryRun=All`, and is always plain, its query decoded. The floor of a standing token and the api's floor judge by it.
 * @param entry The table's entry: its name and its own class.
 * @param method The request's HTTP method.
 * @param query The request's decoded query, where it has one.
 */
export function requestClassOf(entry: { readonly name: string; readonly class: CommandClass }, method: string, query?: unknown) {
  const dryRun = typeof query === 'object' && query !== null && (query as { readonly dryRun?: unknown }).dryRun === DRY_RUN_ALL;
  return callClassOf(classReadOf(agentClassOf(entry)), { sets: method !== 'GET', dryRun, plain: true }) satisfies ClassWord;
}

/**
 * The forms of `PROPOSED_INSTEAD` that are no entry's whole name but a command of `names` with its first word: each denied by itself.
 * @param names The names of the table's entries.
 */
export const proposedForms = (names: readonly string[]) =>
  PROPOSED_INSTEAD.filter((form) => !names.includes(form) && names.some((name) => form.startsWith(`${name} `)));

/**
 * The client's own verbs (`apps/cli`), which no entry of the table serves, as an agent's fence reads them: a proposal made or undone, and
 * a proposal approved or declined — each an act, which the api judges by who calls (`proposalApproval`; a decline is the person's); the
 * server's upgrade (`server upgrade`), asked of the person, which the allow of `nemia server`, a read, would reach unasked without its
 * own rule; and the library's writes (`library add`, `library rm`), classed by their words: no entry of the table serves them, so
 * no class would be read for them without these rows.
 */
export const CLIENT_CLASSES: readonly { readonly name: string; readonly class: CommandClass }[] = [
  { name: 'propose', class: 'act' },
  { name: 'proposals approve', class: 'act' },
  { name: 'proposals decline', class: 'act' },
  { name: 'server upgrade', class: 'ask' },
  { name: LIBRARY_ADD_WORDS.name, class: LIBRARY_ADD_WORDS.class },
  { name: LIBRARY_RM_WORDS.name, class: LIBRARY_RM_WORDS.class },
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
