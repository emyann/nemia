/**
 * What a command line and the MCP port each have of the other. Every verb of the command table names its tool or its reason to have none
 * or the general verb that does it (`CommandWords.port`), every flag and positional of a verb the port does the key it is or its reason to
 * have none (`WordPort`), and every tool and key a word that gives it or a reason. A general verb named so is checked: the `Api` must
 * route it to each endpoint the verb links. `portBreaks` names what neither says, in both directions, reading each tool's keys off
 * the `Api` (`toolWordsOf`), so a verb, a flag or a key added to one seat alone is a break. Pure.
 */
import type { PairVerdict, PairVerdictOf } from '../contracts/port-pair.contract.ts';
import type { CommandWords, Flag, Positional, VerbPort, WordPort } from './command.ts';
import { RESOURCE_PLURALS } from './api.ts';
import { kindRoutesOf } from './discovery.ts';
import { endpointsOfVerbs } from './kind-route.ts';
import { type DescribedApi, type GeneralVerb, routeToolOf, type ToolWords, toolWordsOf } from './tool-words.ts';
export type { PairVerdict } from '../contracts/port-pair.contract.ts';

/**
 * How one thing of a seat stands (`contracts/port-pair.contract.ts`).
 * @param paired Whether the counterpart the table names is there.
 * @param why The reason the table gives for having none, null where it gives none.
 * @public
 */
export const pairVerdict: PairVerdictOf = (paired, why) => {
  if (why === null) return paired ? 'said' : 'unsaid';
  if (why.trim() === '') return 'blank';
  return paired ? 'stale' : 'said';
};

/** A verb of the table as the rule reads it: its words, whose spec one of the client's own verbs may lack. */
type PortEntry = Pick<CommandWords, 'name' | 'usage' | 'help' | 'served' | 'general' | 'only' | 'port'> &
  Partial<Pick<CommandWords, 'spec'>>;

/**
 * A break of the rule: the entry it is in; the `word` it is about, a flag as typed, a positional as `<key>`, a tool by its name, a key as
 * `<tool>.<key>`, or null for the verb itself; the seat that has it; how it stands; and a sentence that names it and its fix.
 */
export type PortBreak = {
  readonly entry: string;
  readonly word: string | null;
  readonly seat: 'cli' | 'port';
  readonly verdict: Exclude<PairVerdict, 'said'>;
  readonly message: string;
};

/**
 * The reason a verb or a word gives for having no counterpart on the MCP port, null where it names one or says nothing.
 * @param port What the verb or the word says of the port.
 */
export const offPortWhy = (port: VerbPort | WordPort | undefined) => (port !== undefined && 'off' in port ? port.off : null);

/**
 * The general verb that does a verb on the MCP port, whose tool is named as it is, undefined where the verb names none.
 * @param port What the verb says of the port.
 */
export const throughOf = (port: VerbPort | undefined) => (port !== undefined && 'through' in port ? port.through : undefined);

/** The tool `port` picks among its command's, where it names one. */
const toolPicked = (port: WordPort | undefined) => (port !== undefined && 'tool' in port ? port.tool : undefined);

/** The keys `word` fills of its command's arguments: its own, and each its `sets` fills. */
const filledBy = (word: Pick<Flag, 'key' | 'sets'>) => [...(word.key === undefined ? [] : [word.key]), ...Object.keys(word.sets ?? {})];

/**
 * The keys of its command's tools that `word` gives: those its `port` names, none where it says a tool alone or a reason, else the key it
 * fills and each its `sets` fills.
 * @param word A flag or a positional of a command's spec.
 */
export const wordKeysOf = (word: Pick<Flag, 'key' | 'sets' | 'port'>) => {
  const { port } = word;
  if (port !== undefined) return ('keys' in port ? port.keys : []) satisfies readonly string[] as readonly string[];
  return filledBy(word);
};

/** The keys a tool takes: its input's own, and those of each member of a payload that is one of several. */
const keysOf = ({ inputSchema }: ToolWords) => [
  ...new Set([
    ...Object.keys(inputSchema.properties),
    ...(inputSchema.anyOf ?? []).flatMap(({ properties }) =>
      typeof properties === 'object' && properties !== null ? Object.keys(properties) : [],
    ),
  ]),
];

/** What to do of a word of the command line that stands so. */
const WORD_FIX: Readonly<Record<PortBreak['verdict'], string>> = {
  unsaid:
    "is no key of the command's tools and says no reason: name the key it is (`port: { keys }`) or the tool it picks (`port: { tool }`), add the key to the endpoint, or say why the port has none (`port: { off }`)",
  blank: 'says no reason: say in `port.off` why the port has none',
  stale: "is a key of the command's tools and says why it is none: take the reason out",
};

/** What to do of a tool, or a key of one, that stands so. */
const TOOL_FIX: Readonly<Record<PortBreak['verdict'], string>> = {
  unsaid:
    "is given by no word of the command line and says no reason: add the flag that gives it, name it on the word that does (`port`), or say why the shell has none in the verb's `port.own`",
  blank: "says no reason: say in the verb's `port.own` why the shell has none",
  stale:
    "is given by a word of the command line, or is none of the verb's tools or keys, and has a reason: take it out of the verb's `port.own`",
};

/** What to do of a verb that stands so. */
const VERB_FIX: Readonly<Record<PortBreak['verdict'], string>> = {
  unsaid:
    'has no tool on the MCP port and says no reason: link the endpoint its runner calls (`served`), name the general verb that does it (`port: { through }`), or say why in `port: { off }`',
  blank: 'says no reason: say why, in `port.off`, or in `only.why` where the api alone serves it',
  stale: 'has a tool on the MCP port and says why it has none: take `port.off` out',
};

/** What to do of a verb whose `port.through` does not hold. */
const THROUGH_FIX: Readonly<Record<PortBreak['verdict'], string>> = {
  ...VERB_FIX,
  unsaid:
    'says a general verb does it on the MCP port, and that verb does not: link the endpoint its runner calls (`served`) with `tool: false`, name the verb whose route each linked endpoint is, or take `port.through` out and give it a tool',
};

/** The tools `port` says its word gives its keys to, where it says them. */
const toolsSaid = (port: WordPort | undefined) => (port !== undefined && 'on' in port ? port.on : undefined);

/**
 * The names of the tools a word gives its keys to: those it says (`on`), else the one it picks, else every one for a positional, typed
 * whichever is called, and the first alone for a flag. A word with a reason is held against every tool, since it says none has it.
 */
function reachedBy({ word, positional }: SpecWord, tools: readonly ToolWords[]) {
  const every = tools.map(({ name }) => name);
  if (reasonOf(word) !== null) return every;
  const tool = toolPicked(word.port);
  return toolsSaid(word.port) ?? (tool !== undefined ? [tool] : positional ? every : every.slice(0, 1));
}

/** The break of `word` in `entry` where it stands other than `said`, its sentence ending on `fix`. */
const breakOf = (
  entry: string,
  word: string | null,
  seat: PortBreak['seat'],
  verdict: PairVerdict,
  fix: Readonly<Record<PortBreak['verdict'], string>>,
) =>
  (verdict === 'said'
    ? []
    : [{ entry, word, seat, verdict, message: `${word === null ? entry : `${entry}'s ${word}`} ${fix[verdict]}` }]) satisfies PortBreak[];

/** A word of a spec as the rule reads it: how a break spells it, whether it is a positional, and what it says. */
type SpecWord = {
  readonly spelled: string;
  readonly positional: boolean;
  readonly word: Pick<Flag, 'key' | 'sets' | 'port' | 'only'>;
};

/** Why `word` has no key on the port, by its `port` or by its `only`, null where it says neither. */
const reasonOf = (word: SpecWord['word']) => offPortWhy(word.port) ?? word.only?.why ?? null;

/** The words of `spec`, its positionals first. */
const wordsOf = (spec: NonNullable<PortEntry['spec']>) =>
  [
    ...spec.positionals.map((word: Positional) => ({ spelled: `<${word.key}>`, positional: true, word })),
    ...spec.flags.map((word) => ({ spelled: word.flag, positional: false, word })),
  ] satisfies SpecWord[] as SpecWord[];

/** The breaks of the words of `entry`'s spec, with the keys they give to each of `tools`, by its name, and the tools they pick. */
function wordBreaks(entry: string, spec: NonNullable<PortEntry['spec']>, tools: readonly ToolWords[]) {
  const keys = new Map(tools.map((tool) => [tool.name, new Set(keysOf(tool))]));
  const given = new Map(tools.map(({ name }) => [name, new Set<string>()]));
  const picked = new Set<string>();
  const breaks = wordsOf(spec).flatMap((read) => {
    const { spelled, word } = read;
    const why = reasonOf(word);
    const named = why === null ? wordKeysOf(word) : filledBy(word);
    const tool = toolPicked(word.port);
    const reached = reachedBy(read, tools);
    const paired =
      (named.length > 0 || tool !== undefined) &&
      named.every((key) => reached.some((name) => keys.get(name)?.has(key))) &&
      (toolsSaid(word.port) ?? []).every((name) => named.some((key) => keys.get(name)?.has(key))) &&
      (tool === undefined || keys.has(tool));
    if (paired) for (const name of reached) for (const key of named) given.get(name)?.add(key);
    if (paired && tool !== undefined) picked.add(tool);
    return breakOf(entry, spelled, 'cli', pairVerdict(paired, why), WORD_FIX);
  });
  return { breaks, given, picked };
}

/**
 * The breaks of `tools`, the verb's, against what its words give: each tool but the first, which the verb alone calls, picked by a word;
 * each key of a tool given to that tool by one; and each reason of `own` naming a tool or a key there is.
 */
function toolBreaks(
  entry: string,
  tools: readonly ToolWords[],
  { given, picked }: { readonly given: ReadonlyMap<string, ReadonlySet<string>>; readonly picked: ReadonlySet<string> },
  own: Readonly<Record<string, string>>,
) {
  const reason = (name: string) => (Object.hasOwn(own, name) ? (own[name] ?? null) : null);
  const found = tools.flatMap((tool, at) => [
    ...breakOf(entry, tool.name, 'port', pairVerdict(at === 0 || picked.has(tool.name), reason(tool.name)), TOOL_FIX),
    ...keysOf(tool).flatMap((key) =>
      breakOf(entry, `${tool.name}.${key}`, 'port', pairVerdict(given.get(tool.name)?.has(key) ?? false, reason(key)), TOOL_FIX),
    ),
  ]);
  const there = new Set(tools.flatMap((tool) => [tool.name, ...keysOf(tool)]));
  const gone = Object.keys(own).filter((name) => !there.has(name));
  return [...found, ...gone.flatMap((name) => breakOf(entry, name, 'port', 'stale', TOOL_FIX))];
}

/** The break of an entry the port does and whose command line is said nowhere. */
const noSpec = (name: string) =>
  ({
    entry: name,
    word: null,
    seat: 'cli',
    verdict: 'unsaid',
    message: `${name} is on the MCP port and has no spec, so what its command line takes is said nowhere: give it its spec`,
  }) satisfies PortBreak;

/** What `portBreaks` reads beside an entry: the `Api`, and the endpoints of each general verb that an entry of the table is. */
type Generals = { readonly api: DescribedApi; readonly reached: ReadonlyMap<GeneralVerb, readonly string[]> };

/**
 * The breaks of an entry that says the general verb `verb` does it: the verb itself, where it has a tool of its own besides, links no
 * endpoint, or links one `verb` does not reach; and each of its words that is no key of the endpoints it links. A general verb's keys are
 * its own entry's to say, so none is asked for here.
 */
function throughBreaks({ name, served, spec }: PortEntry, verb: GeneralVerb, tools: readonly ToolWords[], { api, reached }: Generals) {
  const endpoints = reached.get(verb) ?? [];
  const links = served ?? [];
  const paired = tools.length === 0 && links.length > 0 && links.every((link) => endpoints.includes(link.endpoint));
  if (!paired) return breakOf(name, null, 'cli', pairVerdict(false, null), THROUGH_FIX);
  if (spec === undefined) return [noSpec(name)];
  return wordBreaks(
    name,
    spec,
    links.map((link) => routeToolOf(api, link.endpoint)),
  ).breaks;
}

/** The breaks of one entry, whose tools are `tools`. */
function entryBreaks(entry: PortEntry, tools: readonly ToolWords[], generals: Generals) {
  const { name, only, port, spec } = entry;
  const through = throughOf(port);
  if (through !== undefined) return throughBreaks(entry, through, tools, generals);
  if (only?.side === 'api') return breakOf(name, null, 'port', pairVerdict(false, only.why), VERB_FIX);
  const verb = breakOf(name, null, 'cli', pairVerdict(tools.length > 0, offPortWhy(port)), VERB_FIX);
  if (tools.length === 0) return verb;
  if (spec === undefined) return [...verb, noSpec(name)];
  const words = wordBreaks(name, spec, tools);
  return [...verb, ...words.breaks, ...toolBreaks(name, tools, words, port !== undefined && 'own' in port ? port.own : {})];
}

/**
 * Where the command line and the MCP port lack something of each other that the table does not say, a break each: a verb with no tool and
 * no reason; a verb said to be done by a general verb that does not reach its endpoints, or that is none of `entries`; a flag or a
 * positional of a verb the port does that is no key of it and says no reason; a verb the port does and no spec; a tool
 * or a key no word gives and no reason covers; and a reason that says nothing, or that is no longer true. An entry the api alone serves is
 * a tool with no command line, which its `only.why` excuses.
 * @param entries The verbs of the command table and the client's own, each with its links, its spec and what it says of the port.
 * @param api The Api whose endpoints the links name, which each tool's keys are read off.
 */
export function portBreaks(entries: readonly PortEntry[], api: DescribedApi) {
  const tools = new Map<string, ToolWords[]>();
  for (const { verb, words } of toolWordsOf(entries, [], api)) tools.set(verb.name, [...(tools.get(verb.name) ?? []), words]);
  const routes = kindRoutesOf(api, Object.values(RESOURCE_PLURALS));
  const reached = new Map(
    entries.flatMap(({ general }) => (general === undefined ? [] : [[general, endpointsOfVerbs(routes, [general])] as const])),
  );
  return entries.flatMap((entry) => entryBreaks(entry, tools.get(entry.name) ?? [], { api, reached }) satisfies PortBreak[] as PortBreak[]);
}
