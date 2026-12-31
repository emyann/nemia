/**
 * What an act says, worked out from it alone (`Act`, remedy.ts: a command of the commands table with its arguments): whether it may be
 * kept (`actJudged`), its command line (`actLine`), the tool of the MCP port that does it (`actCall`) and the request of the api that call
 * makes (`actRequest`); and, for whoever offers it to a person, what is left to give (`actBlanks`, `actWith`), what to ask of whether
 * they may do it (`actAsked`) and whether they confirm it first (`actConfirmed`). Nobody writes one of them beside an act. The
 * command's own words are all that is read: its positionals and flags, its `check`, its links and what each word is on the port, so a
 * command added to the table is an act with nothing said here. An act names no namespace where its command takes none: whoever asks for
 * its call gives the one of the object it is offered for. Pure.
 */
import type { ActArgumentFacts, ActFacts, ActRefusal, ActRefusalOf } from '../contracts/act-refusal.contract.ts';
import type { FlagSaidOf } from '../contracts/act-flag.contract.ts';
import { Api, RESOURCE_PLURALS } from './api.ts';
import type { ResourceAttributes } from './auth.ts';
import {
  type Args,
  CLI,
  CommandRefused,
  type CommandWords,
  dollarsOf,
  type Flag,
  parseArgv,
  type Positional,
  type Spec,
} from './command.ts';
import { COMMAND_WORDS } from './commands.ts';
import { EDIT_WORDS } from './commands-client.ts';
import { COPY_WORDS, DECIDE_WORDS, DELETE_WORDS, LABEL_WORDS } from './commands-general.ts';
import { factoryDeleteQuery, runDeleteQuery } from './delete-switches.ts';
import { PRODUCT_FATES } from './words-deletion.ts';
import { kindRoutesOf } from './discovery.ts';
import { kindRouteOf } from './kind-route.ts';
import { offPortWhy, wordKeysOf } from './port-words.ts';
import type { Act, ActArgument, ActCall, ActValue, Remedy, ServedAct, ServedRemedy } from './remedy.ts';
import { REQUEST_ATTRIBUTES } from './request-attributes.ts';
import { toolRequestOf } from './tool-request.ts';
import { type GeneralVerb, routeToolOf, type ToolWords, toolWordsOf } from './tool-words.ts';

/** The commands an act may name: a table of their words. */
export type ActTable = readonly CommandWords[];

/**
 * The commands an act names: every one the client holds, the general verbs on one object that change it, `edit`, and `decide`, which says
 * what a run asks before it is answered.
 */
export const ACT_WORDS: ActTable = [...COMMAND_WORDS, LABEL_WORDS, DELETE_WORDS, COPY_WORDS, EDIT_WORDS, DECIDE_WORDS];

/** The arguments of an act by key, each a value: what is typed once every choice is made and every open one filled. */
type Filled = Readonly<Record<string, ActValue>>;

/** What a line says of an argument by its key: the words of its value, none for a switch given. */
export type Said = Readonly<Record<string, readonly string[]>>;

/**
 * What is wrong with an act, the first thing wrong alone, or null for one that may be kept.
 * @param act The act's facts, read off its command's words.
 */
export const actRefusal: ActRefusalOf = (act) => {
  if (!act.known) return 'CommandUnknown';
  if (act.args.some((one) => one.takes === 'untaken')) return 'ArgumentUnknown';
  if (act.args.some((one) => one.takes === 'required' && !one.given)) return 'ArgumentRequired';
  if (act.args.some((one) => !one.fits)) return 'ArgumentInvalid';
  if (!act.readsBack) return 'ArgumentsDisagree';
  return act.checked ? null : 'CheckRefused';
};

/**
 * Whether an act's command line says a flag of its command: one with a key where the act gives its argument, under its full spelling; one
 * that only sets a value for that value alone, where neither the command nor another flag of the line sets it already.
 * @param flag What the flag is beside the act's arguments.
 */
export const flagSaid: FlagSaidOf = (flag) =>
  flag.keyed ? flag.given && !flag.speltByAnother : flag.setsWhatIsGiven && !flag.setsTheDefault && !flag.setByAnother;

/** Where a command takes an argument: a positional, a flag with its key, or the values its flags set there. */
type Place =
  | { readonly by: 'positional'; readonly word: Positional }
  | { readonly by: 'flag'; readonly word: Flag }
  | { readonly by: 'sets'; readonly values: readonly string[] };

/** Where `spec` takes the argument `key`, undefined where it has no such argument. */
function placeOf(spec: Spec, key: string) {
  const positional = spec.positionals.find((p) => p.key === key);
  if (positional !== undefined) return { by: 'positional', word: positional } satisfies Place as Place;
  const flag = spec.flags.find((f) => f.key === key);
  if (flag !== undefined) return { by: 'flag', word: flag } satisfies Place as Place;
  const values = [...spec.flags.map((f) => f.sets), spec.defaults].flatMap((sets) =>
    sets !== undefined && Object.hasOwn(sets, key) ? [String(sets[key])] : [],
  );
  return values.length === 0 ? undefined : ({ by: 'sets', values } satisfies Place as Place);
}

/** Whether the argument at `place` takes several values, as a list. */
const takesMany = (place: Place | undefined) =>
  (place?.by === 'positional' && place.word.takes === 'many') || (place?.by === 'flag' && place.word.many === true);

/**
 * Whether a command takes several of an argument.
 * @param spec The command's spec.
 * @param key The argument's key.
 */
export const severalTaken = (spec: Spec, key: string) => takesMany(placeOf(spec, key));

/** Whether one text is of the kind the word takes: a name is no blank. */
const textFits = (word: Positional | Flag, value: unknown) => typeof value === 'string' && (word.kind !== 'name' || value.trim() !== '');

/** Whether `value`, one value and no list, is of the kind the command takes at `place`. */
function oneFits(place: Place, value: unknown) {
  if (place.by === 'sets') return typeof value === 'string' && place.values.includes(value);
  if (place.word.kind === 'switch') return typeof value === 'boolean';
  if (place.word.kind === 'amount') return typeof value === 'number' && dollarsOf(String(value)) !== undefined;
  return textFits(place.word, value);
}

/** Whether a switch, or a value flags only set, stands at `place`: a line has no word there that a person could choose or fill. */
const wordless = (place: Place) => place.by === 'sets' || place.word.kind === 'switch';

/** The values a choice may take, whole: each after what is written ahead of it. */
const chosenOf = ({ choice, before }: Extract<ActArgument, { choice: unknown }>) =>
  before === undefined ? choice : choice.map((one) => `${before}${one}`);

/** Whether what an act gives at `place` is of the kind the command takes there. */
function argumentFits(place: Place, argument: ActArgument) {
  if ('open' in argument) return !wordless(place);
  if ('choice' in argument) return !wordless(place) && chosenOf(argument).every((one) => oneFits(place, one));
  const { value } = argument;
  if (!takesMany(place)) return oneFits(place, value);
  return Array.isArray(value) && value.length > 0 && value.every((one) => oneFits(place, one));
}

/** `one`, a value chosen or filled in, as the command takes it at `place`: an item of a list where it takes several. */
const asTaken = (place: Place | undefined, one: string | number) => (takesMany(place) ? [String(one)] : one) satisfies ActValue as ActValue;

/** Whether the argument at `place` is an amount, which is given as a number. */
const isAmount = (place: Place | undefined) => place !== undefined && place.by !== 'sets' && place.word.kind === 'amount';

/** What stands for an open argument while its act is judged: its word after what is written ahead of it, or an amount. */
const standIn = (place: Place | undefined, { open, before = '' }: Extract<ActArgument, { open: string }>) =>
  isAmount(place) ? 1 : `${before}${open}`;

/** Every value an argument may take, a list of one but for a choice. */
const valuesOf = (spec: Spec, key: string, argument: ActArgument) => {
  const place = placeOf(spec, key);
  if ('value' in argument) return [argument.value];
  if ('open' in argument) return [asTaken(place, standIn(place, argument))];
  return chosenOf(argument).map((one) => asTaken(place, one));
};

/** The ways `act` may be filled, as it is judged: each choice tried with the others at their first value. */
function fillings(spec: Spec, act: Act) {
  const each = Object.entries(act.args).map(([key, argument]) => ({ key, values: valuesOf(spec, key, argument) }));
  const first: Filled = Object.fromEntries(each.flatMap(({ key, values }) => (values[0] === undefined ? [] : [[key, values[0]]])));
  return [first, ...each.flatMap(({ key, values }) => values.slice(1).map((value) => ({ ...first, [key]: value })))] satisfies Filled[];
}

/**
 * What a line says of a value, undefined for a switch that is off.
 * @param value The value given.
 */
export const saidOf = (value: string | number | boolean | readonly string[]) => {
  const said: readonly string[] | undefined =
    value === false ? undefined : value === true ? [] : typeof value === 'object' ? value : [String(value)];
  return said;
};

/** Whether the line gives everything `sets` sets, by the words it says. */
const setsGiven = (sets: Flag['sets'], said: Said) =>
  sets !== undefined && Object.entries(sets).every(([key, value]) => said[key]?.length === 1 && said[key]?.[0] === value);

/** Whether `outer` sets everything `inner` does, to the same. */
const setsAll = (outer: Flag['sets'], inner: Flag['sets']) =>
  inner !== undefined && outer !== undefined && Object.entries(inner).every(([key, value]) => outer[key] === value);

/** The flags of `spec` a line that gives `said` says, in the spec's order (`flagSaid`). */
function flagsSaid(spec: Spec, said: Said) {
  const given = (flag: Flag) => flag.key !== undefined && said[flag.key] !== undefined;
  return spec.flags.filter((flag) =>
    flagSaid({
      keyed: flag.key !== undefined,
      given: given(flag),
      speltByAnother: spec.flags.some((other) => other.key === flag.key && other.flag.length > flag.flag.length),
      setsWhatIsGiven: setsGiven(flag.sets, said),
      setsTheDefault: setsAll(spec.defaults, flag.sets),
      setByAnother: spec.flags.some((other) => given(other) && setsAll(other.sets, flag.sets)),
    }),
  );
}

/** A flag with its value: joined to a value that starts as a flag does, so none is read as one, and apart otherwise. */
const flagWords = (flag: Flag, value: string) =>
  flag.kind === 'text' && flag.flag.startsWith('--') && value.startsWith('-') ? [`${flag.flag}=${value}`] : [flag.flag, value];

/** The words of the command line that gives `said`, after the command's name: a rest is said last, since it takes every word after it. */
function argvOf(spec: Spec, said: Said) {
  const words = (rest: boolean) => spec.positionals.filter((p) => (p.takes === 'rest') === rest).flatMap((p) => said[p.key] ?? []);
  const flags = flagsSaid(spec, said).flatMap((flag) => {
    const values = flag.key === undefined || flag.kind === 'switch' ? [] : (said[flag.key] ?? []);
    return values.length === 0 ? [flag.flag] : values.flatMap((value) => flagWords(flag, value));
  });
  return [...words(false), ...flags, ...words(true)];
}

/** What a line says of the arguments `filled`. */
const saidIn = (filled: Filled) =>
  Object.fromEntries(
    Object.entries(filled).flatMap(([key, value]) => {
      const said = saidOf(value);
      return said === undefined ? [] : [[key, said] as const];
    }),
  ) satisfies Said;

/** The arguments the command line of `filled` is read as, or undefined where the command's own words refuse it. */
function readBack(spec: Spec, filled: Filled) {
  try {
    return parseArgv(spec, argvOf(spec, saidIn(filled)));
  } catch (err) {
    if (err instanceof CommandRefused) return undefined;
    throw err;
  }
}

/** Whether `read` gives every argument of `filled` as it is given, a switch that is off being none. */
const readsAs = (read: Args, filled: Filled) =>
  Object.entries(filled).every(([key, value]) =>
    value === false ? read[key] === undefined : JSON.stringify(read[key]) === JSON.stringify(value),
  );

/** The plural of the kind a resource is typed for, by its plural or its singular in any case, as the client reads it. */
function pluralOf(word: string) {
  const typed = word.toLowerCase();
  return Object.entries(RESOURCE_PLURALS).find(([kind, plural]) => plural === typed || kind.toLowerCase() === typed)?.[1];
}

/** Whether each resource an argument of the general verb `verb` may name is one the api does it to; one left open may. */
function resourceFits(verb: GeneralVerb, argument: ActArgument) {
  if ('open' in argument) return true;
  const named = 'choice' in argument ? chosenOf(argument) : [argument.value];
  return named.every((one) => {
    const plural = pluralOf(String(one).split('/')[0] ?? '');
    return plural !== undefined && routeFor(verb, plural) !== undefined;
  });
}

/** The facts of each argument `act` gives, then of each its command requires and it leaves out, by key. */
function argumentsRead({ spec, general }: CommandWords, act: Act) {
  const required = spec.positionals.filter((p) => p.takes === 'required').map((p) => p.key);
  const given = Object.entries(act.args).map(([key, argument]) => {
    const place = placeOf(spec, key);
    const takes = place === undefined ? 'untaken' : required.includes(key) ? 'required' : 'optional';
    const ofKind = general === undefined || key !== 'resource' || resourceFits(general, argument);
    const fits = place === undefined || (ofKind && argumentFits(place, argument));
    return { key, facts: { takes, given: true, fits } satisfies ActArgumentFacts };
  });
  const missing = required
    .filter((key) => !Object.hasOwn(act.args, key))
    .map((key) => ({ key, facts: { takes: 'required', given: false, fits: true } satisfies ActArgumentFacts }));
  return [...given, ...missing];
}

/** Whether an argument is right alone: one the command takes, given where it is required, of its kind. */
const rightAlone = ({ takes, given, fits }: ActArgumentFacts) => takes !== 'untaken' && (given || takes === 'optional') && fits;

/** What is wrong with an act: why, and the key of the argument it is about, null where it is about none alone. */
export type ActRefused = { readonly reason: ActRefusal; readonly argument: string | null };

/** The argument a refusal is about, by its reason; none for a reason of the whole act. */
const ABOUT: Readonly<Partial<Record<ActRefusal, (facts: ActArgumentFacts) => boolean>>> = {
  ArgumentUnknown: ({ takes }) => takes === 'untaken',
  ArgumentRequired: ({ takes, given }) => takes === 'required' && !given,
  ArgumentInvalid: ({ fits }) => !fits,
};

/**
 * Why an act may not be kept (`actRefusal`), or null where it may: its command is none of the table, its arguments are not those the
 * command takes, or its command line, typed, would be read as others or refused by the command's own check. Every value of a choice is
 * tried, and an open argument is judged by its word.
 * @param table The commands an act may name.
 * @param act The act as it is written.
 */
export function actJudged(table: ActTable, act: Act) {
  const words = table.find((w) => w.name === act.command);
  const args = words === undefined ? [] : argumentsRead(words, act);
  const ways =
    words === undefined || !args.every(({ facts }) => rightAlone(facts))
      ? []
      : fillings(words.spec, act).map((filled) => ({ filled, read: readBack(words.spec, filled) }));
  const facts: ActFacts = {
    known: words !== undefined,
    args: args.map((one) => one.facts),
    readsBack: ways.every(({ filled, read }) => read !== undefined && readsAs(read, filled)),
    checked: ways.every(({ read }) => read === undefined || (words?.check?.(read) ?? null) === null),
  };
  const reason = actRefusal(facts);
  if (reason === null) return null;
  const about = ABOUT[reason];
  const found = about === undefined ? undefined : args.find((one) => about(one.facts));
  return { reason, argument: found?.key ?? null } satisfies ActRefused as ActRefused;
}

/** A word that a shell reads as it is written, whatever shell it is. */
const PLAIN = /^[A-Za-z0-9_@%+=:,./-]+$/;

/** `text` as a shell reads it back: as it is where it is plain, else between single quotes. */
const quoted = (text: string) => (PLAIN.test(text) ? text : `'${text.replaceAll("'", String.raw`'\''`)}'`);

/** What is written ahead of an argument to give, as what is made of it carries it: left out where nothing is. */
const beforeOf = ({ before }: Exclude<ActArgument, { value: unknown }>) => (before === undefined ? {} : { before });

/**
 * What a line shows of an argument: its value, or what is still to be chosen or filled in, between angle brackets.
 * @param argument The argument of the act.
 */
export const shownOf = (argument: ActArgument) => {
  if ('value' in argument) return saidOf(argument.value);
  return [`${argument.before ?? ''}<${'choice' in argument ? argument.choice.join('|') : argument.open}>`];
};

/**
 * The command line that gives `said`, each word quoted for a shell where it needs it.
 * @param words The command's words.
 * @param said What the line says of each argument, by its key.
 */
export const lineSaying = (words: CommandWords, said: Said) => [CLI, words.name, ...argvOf(words.spec, said).map(quoted)].join(' ');

/**
 * The command line of an act, each word quoted for a shell where it needs it, a choice as `'<a|b>'` and an open argument as `'<word>'`,
 * so that one pasted unfilled runs nothing else; null where the table has no such command.
 * @param table The commands an act may name.
 * @param act The act, one that may be kept (`actJudged`).
 */
export function actLine(table: ActTable, act: Act) {
  const words = table.find((w) => w.name === act.command);
  if (words === undefined) return null;
  const said: Said = Object.fromEntries(
    Object.entries(act.args).flatMap(([key, argument]) => {
      const shown = shownOf(argument);
      return shown === undefined ? [] : [[key, shown] as const];
    }),
  );
  return lineSaying(words, said);
}

/** The tools of each command asked for, read off the `Api` once: neither changes while a process runs. */
const TOOLS = new WeakMap<CommandWords, readonly ToolWords[]>();

/** The tools of `words` on the MCP port, in the order of its links. */
function toolsFor(words: CommandWords) {
  const made = TOOLS.get(words);
  if (made !== undefined) return made;
  const tools = toolWordsOf([words], [], Api).map((one) => one.words);
  TOOLS.set(words, tools);
  return tools;
}

/** The `type` a JSON schema says, undefined where it says none. */
const typeIn = (schema: unknown) => (typeof schema === 'object' && schema !== null && 'type' in schema ? schema.type : undefined);

/** What a key of a tool takes, as its schema says it; null for a shape no word of a command line gives. */
function shapeOf(schema: ToolWords['inputSchema']['properties'][string] | undefined) {
  const type = typeIn(schema);
  if (type === 'string') return 'text';
  if (type === 'number' || type === 'integer') return 'number';
  if (type === 'boolean') return 'switch';
  return type === 'array' && typeIn(schema?.items) === 'string' ? 'list' : null;
}

/** `one` as a number, a text of digits read as one; undefined for anything else. */
function numberIn(one: ActValue | undefined) {
  const number = typeof one === 'string' && one.trim() !== '' ? Number(one) : one;
  return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
}

/** One value as a key of `shape` takes it, undefined where it does not. */
function valueAs(shape: ReturnType<typeof shapeOf>, value: ActValue) {
  const one = Array.isArray(value) && value.length === 1 ? value[0] : value;
  if (shape === 'text') return typeof one === 'string' ? one : undefined;
  if (shape === 'switch') return typeof one === 'boolean' ? one : undefined;
  if (shape === 'number') return numberIn(one);
  if (Array.isArray(value)) return value;
  return typeof value === 'string' ? [value] : undefined;
}

/** An argument for one key of a tool. */
type KeyGiven = readonly [key: string, argument: ActArgument];

/** `given` as a call of `tool` holds them: its arguments and the keys to fill, or null where a key is none of it or of another shape. */
function calledWith(tool: ToolWords, given: readonly KeyGiven[]) {
  const args: Record<string, ActValue> = {};
  const fill: ActCall['fill'] = [];
  for (const [key, argument] of given) {
    const shape = shapeOf(tool.inputSchema.properties[key]);
    if (shape === null) return null;
    const item = shape === 'list';
    if ('open' in argument) fill.push({ key, open: argument.open, ...beforeOf(argument), item });
    else if ('choice' in argument) {
      const choice = argument.choice.flatMap((one) => valueAs(item ? 'text' : shape, one) ?? []);
      if (choice.length < argument.choice.length) return null;
      fill.push({ key, choice: choice.filter((one) => typeof one !== 'boolean'), ...beforeOf(argument), item });
    } else {
      const value = valueAs(shape, argument.value);
      if (value === undefined) return null;
      args[key] = value;
    }
  }
  return { args, fill };
}

/** The words of `spec` a call of `act` gives: each argument with the positional or flag it is, a switch that is off left out. */
const wordsGiven = (spec: Spec, act: Act) =>
  Object.entries(act.args).flatMap(([key, argument]) => {
    if ('value' in argument && argument.value === false) return [];
    const place = placeOf(spec, key);
    return [{ key, argument, word: place === undefined || place.by === 'sets' ? undefined : place.word }];
  });

/** A word given, as `wordsGiven` reads it. */
type WordGiven = ReturnType<typeof wordsGiven>[number];

/** Whether the port has nothing of a word: it says so, or the command line alone takes it. */
const offPort = ({ word }: WordGiven) =>
  word !== undefined && (offPortWhy(word.port) !== null || ('only' in word && word.only !== undefined));

/** The tool a word picks among its command's, undefined where it picks none. */
const toolPicked = ({ word }: WordGiven) => (word?.port !== undefined && 'tool' in word.port ? word.port.tool : undefined);

/** The keys of a tool a word gives, with what each is given; null where it gives several keys what one word says whole. */
function keysGiven({ key, argument, word }: WordGiven) {
  if (word === undefined) return [[key, argument]] satisfies KeyGiven[] as KeyGiven[];
  if (word.port !== undefined) {
    const keys = wordKeysOf(word);
    return keys.length > 1 ? null : (keys.map((one) => [one, argument]) satisfies KeyGiven[] as KeyGiven[]);
  }
  const sets = Object.entries('sets' in word ? (word.sets ?? {}) : {});
  return [[key, argument], ...sets.map(([one, value]) => [one, { value }] as const)] satisfies KeyGiven[] as KeyGiven[];
}

/** The first of several keys given twice is the one the act says itself, so a value a flag sets beside it says nothing new. */
const eachOnce = (given: readonly KeyGiven[]) => given.filter(([key], at) => given.findIndex(([other]) => other === key) === at);

/** The object a general verb's words name, by its resource alone or `<resource>/<name>`, and what its several words say beside the name. */
function objectNamed(resource: string, several: ActArgument | undefined) {
  const cut = resource.indexOf('/');
  const plural = pluralOf(cut < 0 ? resource : resource.slice(0, cut)) ?? resource;
  if (cut >= 0) return { plural, name: resource.slice(cut + 1), several };
  if (several === undefined || !('value' in several) || !Array.isArray(several.value)) return { plural, name: undefined, several };
  const [name, ...left] = several.value;
  return { plural, name, several: left.length === 0 ? undefined : ({ value: left } satisfies ActArgument) };
}

/** The arguments of `act` as its general verb's tool takes them: the object apart from its resource, whichever word names it. */
function generalGiven(spec: Spec, act: Act) {
  const { resource } = act.args;
  if (resource === undefined || !('value' in resource)) return null;
  const many = spec.positionals.find((p) => p.takes === 'many');
  const { plural, name, several } = objectNamed(String(resource.value), many && act.args[many.key]);
  const own = many === undefined ? [] : wordKeysOf(many).filter((key) => key !== 'name');
  const rest = wordsGiven(spec, act).filter(({ key }) => key !== 'resource' && key !== many?.key);
  if (rest.some(offPort) || (several !== undefined && own.length === 0)) return null;
  const given: KeyGiven[] = [
    ['resource', { value: plural }],
    ...(name === undefined ? [] : [['name', { value: name }] as const]),
    ...(several === undefined ? [] : own.map((key) => [key, several] as const)),
    ...rest.flatMap((one) => keysGiven(one) ?? []),
  ];
  return { plural, given: eachOnce(given) };
}

/** The endpoint `verb` calls for a kind, and whether it is asked within a namespace; undefined where the `Api` has none. */
function routeFor(verb: GeneralVerb, plural: string) {
  const routes = kindRoutesOf(Api, Object.values(RESOURCE_PLURALS));
  for (const scope of ['namespace', 'all'] as const) {
    const route = kindRouteOf(routes, { verb, plural, scope });
    if (route.kind === 'route') return { endpoint: route.endpoint, namespaced: scope === 'namespace' };
  }
  return undefined;
}

/** The call of `tool` that `given` makes, in `namespace` where it takes one: null where a key it requires is not given. */
function callOf(tool: ToolWords, given: readonly KeyGiven[], namespace: string | undefined) {
  const placed = namespace === undefined || !('namespace' in tool.inputSchema.properties) || given.some(([key]) => key === 'namespace');
  const held = calledWith(tool, placed ? given : [['namespace', { value: namespace }], ...given]);
  if (held === null) return null;
  const { args, fill } = held;
  const lacks = (tool.inputSchema.required ?? []).some((key) => !Object.hasOwn(args, key) && !fill.some((one) => one.key === key));
  return lacks ? null : ({ tool: tool.name, arguments: args, fill } satisfies ActCall as ActCall);
}

/** The tool `act` calls among its command's, by the words it gives, and what each gives it; null where the port cannot do it. */
function linkedGiven(words: CommandWords, act: Act) {
  const given = wordsGiven(words.spec, act);
  const picked = [...new Set(given.flatMap((one) => toolPicked(one) ?? []))];
  const tools = toolsFor(words);
  const tool = picked.length === 0 ? tools[0] : tools.find((one) => one.name === picked[0]);
  const keys = given.map(keysGiven);
  if (tool === undefined || picked.length > 1 || given.some(offPort) || keys.includes(null)) return null;
  return { tool, given: eachOnce(keys.flatMap((one) => one ?? [])) };
}

/**
 * The tool of the MCP port that does an act, with its arguments and the keys still to fill; null where the port has none for what the act
 * gives: a command, or a word of it, the port leaves out, or one whose key takes another shape than the word gives.
 * @param table The commands an act may name.
 * @param act The act, one that may be kept (`actJudged`).
 * @param namespace The namespace of the object the act is offered for, given where the tool takes one and the act says none.
 */
export function actCall(table: ActTable, act: Act, namespace: string) {
  const words = table.find((w) => w.name === act.command);
  if (words === undefined) return null;
  if (words.general === undefined) {
    const linked = linkedGiven(words, act);
    return linked === null ? null : callOf(linked.tool, linked.given, namespace);
  }
  const general = generalGiven(words.spec, act);
  const route = general === null ? undefined : routeFor(words.general, general.plural);
  const [tool] = toolsFor(words);
  if (general === null || route === undefined || tool === undefined) return null;
  return callOf(tool, general.given, route.namespaced ? namespace : undefined);
}

/**
 * The arguments of a delete as the endpoint of its kind takes them: the choices a run or a factory takes as its query, any other's as
 * given.
 */
function deleteRouted(resource: string, given: Omit<ActCall['arguments'], 'resource'>) {
  const { deleteBranches, forceUnmerged, cancelRuns, products: asked, ...kept } = given;
  const switches = {
    deleteBranches: deleteBranches === true,
    forceUnmerged: forceUnmerged === true,
    cancelRuns: cancelRuns === true,
    products: PRODUCT_FATES.find((fate) => fate === asked) ?? null,
  };
  if (resource === RESOURCE_PLURALS.Run) return { ...kept, ...runDeleteQuery(switches) };
  return resource === RESOURCE_PLURALS.Factory ? { ...kept, ...factoryDeleteQuery(switches) } : given;
}

/** The tool of the endpoint a general call finds, with the arguments that endpoint takes. */
function routedTo(verb: GeneralVerb, given: ActCall['arguments']) {
  const { resource, ...rest } = given;
  const route = routeFor(verb, String(resource));
  if (route === undefined) return null;
  const args = verb === 'delete' ? deleteRouted(String(resource), rest) : rest;
  return { tool: routeToolOf(Api, route.endpoint), args };
}

/** The tool `call` calls, and what it is given: of a general verb's, the endpoint's own for the kind it names; null where there is none. */
function calledTool(table: ActTable, act: Act, call: ActCall) {
  const tool = table
    .filter((w) => w.name === act.command)
    .flatMap(toolsFor)
    .find((one) => one.name === call.tool);
  if (tool === undefined) return null;
  return tool.kind === 'link' ? { tool, args: { ...tool.defaults, ...call.arguments } } : routedTo(tool.verb, call.arguments);
}

/**
 * The request of the api an act makes (`toolRequestOf`): that of its call, the endpoint of a general verb found for the kind it names. Null
 * where it has no call, such as a command of this machine's own, and where a choice or an open argument is still to be filled.
 * @param table The commands an act may name.
 * @param act The act, one that may be kept (`actJudged`).
 * @param namespace The namespace of the object the act is offered for.
 */
export function actRequest(table: ActTable, act: Act, namespace: string) {
  const call = actCall(table, act, namespace);
  if (call === null || call.fill.length > 0) return null;
  const called = calledTool(table, act, call);
  return called === null ? null : toolRequestOf(called.tool, called.args);
}

/** `value` where it is a name, undefined where it is none. */
const nameIn = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined);

/**
 * What to ask of whether a caller may do an act (`POST /api/selfsubjectaccessreviews`): the verb and the resource of the endpoint its
 * call reaches, with the object it names and the namespace it is in. Asked before its choices are made too, whatever they are. Null
 * where it has no call.
 * @param table The commands an act may name.
 * @param act The act, one that may be kept (`actJudged`).
 * @param namespace The namespace of the object the act is offered for.
 */
export function actAsked(table: ActTable, act: Act, namespace: string) {
  const call = actCall(table, act, namespace);
  const called = call === null ? null : calledTool(table, act, call);
  if (called === null) return null;
  const { verb, resource, subresource } = REQUEST_ATTRIBUTES[called.tool.endpoint];
  const name = nameIn(called.args.name);
  const within = nameIn(called.args.namespace);
  return {
    verb,
    resource,
    ...(subresource === null ? {} : { subresource }),
    ...(name === undefined ? {} : { name }),
    ...(within === undefined ? {} : { namespace: within }),
  } satisfies ResourceAttributes as ResourceAttributes;
}

/**
 * Whether a person confirms an act before it is sent: one whose command is asked of them, or that is a read only under some of its words,
 * or that the table does not hold. One that only reads, or that an agent may do unasked or answers for them, is sent as it is pressed.
 * @param table The commands an act may name.
 * @param act The act, one that may be kept (`actJudged`).
 */
export function actConfirmed(table: ActTable, act: Act) {
  const held = table.find((w) => w.name === act.command)?.class;
  return held !== 'read' && held !== 'act' && held !== 'answer';
}

/**
 * The words of an act for a process, as its command line is split: the command's own words, then its arguments', none quoted; null where
 * the table has no such command, or a choice or an open argument is still to be given (`actBlanks`).
 * @param table The commands an act may name.
 * @param act The act, one that may be kept (`actJudged`).
 */
export function actArgv(table: ActTable, act: Act) {
  const spec = table.find((w) => w.name === act.command)?.spec;
  const filled = Object.entries(act.args).flatMap(([key, argument]) => ('value' in argument ? [[key, argument.value] as const] : []));
  if (spec === undefined || filled.length < Object.keys(act.args).length) return null;
  return [...act.command.split(' '), ...argvOf(spec, saidIn(Object.fromEntries(filled)))];
}

/** What is left to give of an argument of an act: the values it is chosen from, or the word that names it and whether it is an amount. */
export type ActBlank =
  | { readonly key: string; readonly choice: readonly (string | number)[]; readonly before?: string }
  | { readonly key: string; readonly open: string; readonly before?: string; readonly amount: boolean };

/**
 * What a person gives an act before it is sent, in the order of its arguments: each choice to make and each open argument to fill.
 * @param table The commands an act may name.
 * @param act The act, one that may be kept (`actJudged`).
 */
export function actBlanks(table: ActTable, act: Act) {
  const spec = table.find((w) => w.name === act.command)?.spec;
  return Object.entries(act.args).flatMap(([key, argument]) => {
    if ('value' in argument) return [];
    const blank: ActBlank =
      'choice' in argument
        ? { key, choice: argument.choice, ...beforeOf(argument) }
        : { key, open: argument.open, ...beforeOf(argument), amount: isAmount(spec === undefined ? undefined : placeOf(spec, key)) };
    return [blank];
  });
}

/**
 * An act with what a person gave it: each choice and each open argument they gave a value of is that value, an item of a list where its
 * command takes several; one they gave none stays to be given. Whether it may be sent is `actJudged`'s to say.
 * @param table The commands an act may name.
 * @param act The act as it is offered.
 * @param given What they gave, by the argument's key.
 */
export function actWith(table: ActTable, act: Act, given: Readonly<Record<string, string | number>>) {
  const spec = table.find((w) => w.name === act.command)?.spec;
  const args = Object.entries(act.args).map(([key, argument]) => {
    const value = given[key];
    if ('value' in argument || value === undefined) return [key, argument] as const;
    return [key, { value: asTaken(spec === undefined ? undefined : placeOf(spec, key), value) }] as const;
  });
  return { command: act.command, args: Object.fromEntries(args) } satisfies Act as Act;
}

/**
 * An act as it is served, with its line and its call; null where it may no longer be kept, its command renamed since it was written.
 * @param table The commands an act may name.
 * @param act The act as it was written.
 * @param namespace The namespace of the object the act is offered for.
 */
export function actServed(table: ActTable, act: Act, namespace: string) {
  const line = actJudged(table, act) === null ? actLine(table, act) : null;
  return line === null ? null : ({ ...act, line, call: actCall(table, act, namespace) } satisfies ServedAct as ServedAct);
}

/**
 * Remedies as they are served, in their order: one of whose acts may no longer be kept is left out whole, since half of a way out is none.
 * @param table The commands an act may name.
 * @param remedies The remedies as they were written.
 * @param namespace The namespace of the object they are offered for.
 */
export const remediesServed = (table: ActTable, remedies: readonly Remedy[], namespace: string) =>
  remedies.flatMap((remedy) => {
    const acts = 'acts' in remedy ? remedy.acts.flatMap((act) => actServed(table, act, namespace) ?? []) : [];
    const served: ServedRemedy = 'acts' in remedy ? { name: remedy.name, acts } : remedy;
    return 'acts' in remedy && acts.length < remedy.acts.length ? [] : [served];
  });
