/**
 * The search of a factory's definitions (`definitionsSearched`, `GET /api/factories/<name>/search`): the lines of the workflows, agents and
 * skills its own tree and home hold, exactly those a proposal changes, that a pattern matches, each by its object and the step or file an
 * edit names, never a path of the tree. The pattern is the caller's, so it is matched in a context of its own under a time limit
 * (`MATCH_MS`): one that backtracks without end is refused, and never holds the daemon's loop.
 */
import vm from 'node:vm';
import { Effect } from 'effect';
import { DEFINITION_MATCHES_PAGE, type DefinitionMatches, EDITABLE_KINDS, type EditableKind } from 'objects';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { definitionsSwept } from '../definition-index/definition-index.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { noDefinitionsFixes } from '../fixes/fixes.ts';
import { kindRevisions } from '../list-watch/kind-revisions.verb.ts';
import { pageOf } from '../object/page.ts';
import { Invalid } from '../refusal/refusal.ts';
import { cutAt } from '../repository/repository.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { homeSkillsBeside, treeDir, type ProposalPlace } from './current.verb.ts';
import type { DefinitionText } from './edit.ts';
import { textsNow } from './texts.verb.ts';

/** How long the matching of every line may take, in milliseconds. */
const MATCH_MS = 250;

/** The most characters answered of a line that matches. */
const LINE_MOST = 500;

/** What a search asks: the pattern and how it is read, the kind searched where one is, and the page. */
export type DefinitionsAsked = {
  readonly pattern: string;
  readonly fixed?: string;
  readonly ignoreCase?: string;
  readonly kind?: EditableKind;
  readonly limit?: string;
  readonly continue?: string;
};

/** A line searched: the definition it is in, the text of it, and where it stands. */
type Line = Omit<DefinitionText, 'text'> & {
  readonly kind: EditableKind;
  readonly name: string;
  readonly resourceVersion: string;
  readonly line: number;
  readonly text: string;
};

/** The refusal of the pattern, by its cause, ending on the fix. */
const patternRefused = (factory: string, reason: 'FieldValueRequired' | 'FieldValueInvalid', message: string) =>
  new Invalid({ details: { kind: 'Factory', name: factory, causes: [{ reason, field: 'query.pattern' }] }, message });

/** The names of the definitions of `kind` the factory's tree holds, and for a Skill its home's, each once. */
const namesOf = Effect.fnUntraced(function* (place: ProposalPlace, factory: string, kind: EditableKind) {
  if (kind === 'Workflow') return yield* (yield* WorkflowDoor).workflows.list(yield* treeDir(place.home, factory, 'workflows'));
  if (kind === 'Agent') return yield* (yield* AgentDoor).agents.list(yield* treeDir(place.home, factory, 'agents'));
  const tree = yield* treeDir(place.home, factory, 'skills');
  const { skills } = yield* SkillDoor;
  return [...new Set([...(yield* skills.list(tree)), ...(yield* skills.list(homeSkillsBeside(tree)))])];
});

/** Every line of every definition of `kind`, each at the version its definition is served at. */
const linesOf = Effect.fnUntraced(function* (place: ProposalPlace, factory: string, kind: EditableKind) {
  const { of } = yield* kindRevisions(kind).pipe(Effect.provideService(StoreRoot, place.home));
  const lines: Line[] = [];
  for (const name of yield* namesOf(place, factory, kind)) {
    const resourceVersion = String(of(factory, name));
    for (const { text, ...named } of (yield* textsNow(place, factory, kind, name)).texts)
      for (const [i, line] of text
        .replace(/\r?\n$/, '')
        .split(/\r?\n/)
        .entries())
        lines.push({ kind, name, resourceVersion, ...named, line: i + 1, text: line });
  }
  return lines;
});

/** The key a line is sorted and paged by: its kind, its name, its page before its steps before its files, then its number. */
const keyOf = ({ kind, name, step, file, line }: Line) =>
  [kind, name, step !== undefined ? 1 : file !== undefined ? 2 : 0, step ?? file ?? '', String(line).padStart(9, '0')].join('\0');

/** What is run in the context: the pattern compiled there, so that its matching is what the limit stops. */
const MATCHING = 'const re = new RegExp(source, flags); const all = texts; all.flatMap((text, i) => (re.test(text) ? [i] : []))';

/** The lines of `lines` that `asked`'s pattern matches, refused where it is empty, does not compile or runs past the limit. */
const matched = (factory: string, lines: readonly Line[], asked: DefinitionsAsked) => {
  if (asked.pattern === '')
    return Effect.fail(patternRefused(factory, 'FieldValueRequired', 'The pattern is empty: give what a line holds, as pattern.'));
  const source = asked.fixed === 'true' ? asked.pattern.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&') : asked.pattern;
  const flags = asked.ignoreCase === 'true' ? 'i' : '';
  return Effect.try({
    try: () => {
      const texts = lines.map(({ text }) => text);
      const found = vm.runInNewContext(MATCHING, { source, flags, texts }, { timeout: MATCH_MS }) as readonly number[];
      return [...found].flatMap((i) => lines[i] ?? []);
    },
    catch: (err) => {
      const { code, message } = err as { readonly code?: string; readonly message?: string };
      const why = code === 'ERR_SCRIPT_EXECUTION_TIMEOUT' ? 'it took too long to match' : (message ?? String(err));
      return patternRefused(
        factory,
        'FieldValueInvalid',
        `The pattern was not searched: ${why}. Write a simpler regular expression, as JavaScript reads one, or ask fixed to search for the text itself.`,
      );
    },
  });
};

/**
 * The lines of `factory`'s own definitions that match, a page at a time, by kind, name, then the page, the steps and the files of each,
 * then line. A definition whose text does not parse is searched all the same. Refused `Invalid`: a factory with no tree, whose
 * definitions are its repositories' and the library's; a pattern empty, that does not compile or that runs too long; a limit or a token
 * no list takes.
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param asked The pattern and how it is read, the kind searched and the page.
 */
export const definitionsSearched = Effect.fn('definitionsSearched')(function* (
  place: ProposalPlace,
  factory: string,
  asked: DefinitionsAsked,
) {
  const filed = yield* factoryOrNone(factory).pipe(Effect.provideService(StoreRoot, place.home));
  if (filed?.tree === undefined)
    return yield* Effect.fail(
      new Invalid({
        details: {
          kind: 'Factory',
          name: factory,
          causes: [{ reason: 'FieldValueNotSupported', field: 'params.name' }],
          remedies: noDefinitionsFixes(factory),
        },
        message: `${factory} is made from no template, so it holds no definitions of its own: they are its repositories' and your library's.`,
      }),
    );
  yield* definitionsSwept().pipe(Effect.provideService(StoreRoot, place.home));
  const lines = yield* Effect.forEach(asked.kind === undefined ? EDITABLE_KINDS : [asked.kind], (kind) => linesOf(place, factory, kind));
  const found = (yield* matched(factory, lines.flat(), asked)).map((line) => ({ key: keyOf(line), line }));
  found.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const limit = asked.limit === undefined ? null : Number(asked.limit);
  const page = pageOf(found, ({ key }) => key, { limit, continue: asked.continue }, DEFINITION_MATCHES_PAGE);
  if (page instanceof Invalid) return yield* Effect.fail(page);
  return {
    metadata: { remainingItemCount: page.remainingItemCount, ...(page.continue !== undefined && { continue: page.continue }) },
    total: found.length,
    items: page.items.map(({ line: { text, ...at } }) => ({ ...at, ...cutAt(text, LINE_MOST) })),
  } satisfies DefinitionMatches;
});
