/**
 * The reads of the runs and the cards that `nemia get` prints from the api now (`ls`, the bare `inbox`), run on the package's own
 * readings, and the factory's writes a test sets a world up with, said as the words that once typed them (`nemia factory attach …`,
 * `nemia rm <id>`) and run on what the general `apply`, `delete` and `copy` run: a handler of the entry that holds the write, or the
 * factory's whole write (`FACTORY_PUT`) over what the factory is now. No command of the table answers these words any more; this is the
 * test's own way to say a fixture in few words, and each refusal it meets is the handler's.
 */
import { Effect } from 'effect';
import { selectsLabels } from '../src/watch/selector.ts';
import { selectorsIn } from '../src/command/entry.verb.ts';
import { setting } from '../src/config/config.store.ts';
import { howOf } from '../src/summary/how.verb.ts';
import { EngineService } from '../src/runtime-client.ts';
import { cardInPlay, cardLabels } from '../src/inbox/inbox.ts';
import { inboxJudged } from '../src/inbox/inbox.verb.ts';
import { runsListed } from '../src/list/list.verb.ts';
import { Invalid, StoreRoot } from '../src/runner.ts';
import {
  AGENTS_COPY,
  FACTORY_FIRE,
  FACTORY_HIRE,
  FACTORY_PUT,
  FACTORY_RM,
  FACTORY_SCHEDULE,
  FACTORY_TRIGGER,
  FACTORY_UNSCHEDULE,
  FACTORY_UNTRIGGER,
  FACTORY_VOLUME_ADD,
  FACTORY_VOLUME_RM,
  FACTORY_VOLUME_SET,
  RM,
  SUBSCRIBE,
  factoryObject,
} from '../src/runner.ts';
import { wire } from '../src/factory/wiring/wire.verb.ts';

/** The words after a command's own, read as positionals and `--flag value` or `--flag=value` pairs. */
function wordsOf(rest: readonly string[], switches: readonly string[] = []) {
  const positionals: string[] = [];
  const flags: Record<string, string> = {};
  const given: string[] = [];
  for (let at = 0; at < rest.length; at++) {
    const word = rest[at] ?? '';
    if (!word.startsWith('--')) positionals.push(word);
    else if (word.includes('=')) flags[word.slice(2, word.indexOf('='))] = word.slice(word.indexOf('=') + 1);
    else if (switches.includes(word.slice(2))) given.push(word.slice(2));
    else flags[word.slice(2)] = rest[++at] ?? '';
  }
  return { positionals, flags, given };
}

/** The factory `name` as it is served, changed by `change`, and written back whole at the version it was read at. */
const rewritten = (name: string, change: (spec: Record<string, unknown>) => Record<string, unknown>) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    const served = yield* factoryObject(home, name);
    const spec = change({ ...served.spec });
    return yield* FACTORY_PUT.handler({ factory: name, spec: spec as never, resourceVersion: served.metadata.resourceVersion });
  });

/**
 * The handler that runs `argv`, where it is a write the table has no entry for any more, with the input it takes; none where it is not
 * one of them.
 * @param argv The command line, its words as they were typed.
 */
export function removedVerb(argv: readonly string[]) {
  const [first, second, third] = argv;
  if (first === 'subscribe') {
    const { positionals, flags } = wordsOf(argv.slice(1));
    const selectors = argv.flatMap((word, at) => (word === '-l' ? [argv[at + 1] ?? ''] : []));
    const [name = '', task = ''] = positionals.filter((word, at, all) => !(all[at - 1] === '-l'));
    return {
      handler: () =>
        SUBSCRIBE.handler({
          name,
          task,
          ...(selectors.length ? { selectors } : {}),
          ...(flags['digest-every'] === undefined ? {} : { digestEvery: Number(flags['digest-every']) }),
          ...(flags['at-least'] === undefined ? {} : { atLeast: flags['at-least'] }),
        }),
    };
  }
  if (first === 'ls') {
    const selector = argv.flatMap((word, at) => (word === '-l' ? [argv[at + 1] ?? ''] : []));
    const runId = argv.slice(1).find((word, at, all) => !word.startsWith('-') && all[at - 1] !== '-l');
    return { handler: () => Effect.flatMap(selectorsIn({ selector }), (selectors) => runsListed(runId, selectors)) };
  }
  if (first === 'inbox' && (second === undefined || second.startsWith('-'))) {
    const selector = argv.flatMap((word, at) => (word === '-l' ? [argv[at + 1] ?? ''] : []));
    const all = argv.includes('--all');
    return {
      handler: () =>
        Effect.gen(function* () {
          const selectors = yield* selectorsIn({ selector });
          const e = yield* EngineService;
          const cards = yield* inboxJudged(e, yield* howOf());
          const selected = cards.filter((card) => selectsLabels(selectors, cardLabels(card)));
          const shown = all ? selected : selected.filter(cardInPlay);
          return { cards: shown, ended: selected.length - shown.length, defaultStarts: yield* setting('defaultFactoryStarts') };
        }),
    };
  }
  if (first === 'rm') {
    const { positionals, given } = wordsOf(argv.slice(1), ['delete-branches', 'force-unmerged']);
    return {
      handler: () =>
        Effect.forEach(positionals, (runId) =>
          RM.handler({
            runId,
            deleteBranches: given.includes('delete-branches'),
            forceUnmerged: given.includes('force-unmerged'),
            refuses: true,
          }),
        ),
    };
  }
  if (first === 'agents' && second === 'copy') {
    const { positionals, flags } = wordsOf(argv.slice(2));
    const file = positionals[0] ?? '';
    return { handler: () => AGENTS_COPY.handler({ file, name: flags.as ?? (file.split('/').pop() ?? file).replace(/\.md$/, '') }) };
  }
  if (first !== 'factory') return undefined;
  const verb = second === 'volume' || second === 'setting' || second === 'cost-line' || second === 'server' ? `${second} ${third}` : second;
  const rest = argv.slice(second === 'volume' || second === 'setting' || second === 'cost-line' || second === 'server' ? 3 : 2);
  const { positionals: p, flags } = wordsOf(rest);
  const [factory = '', a = '', b = ''] = p;
  switch (verb) {
    case 'attach':
      return { handler: () => wire(factory, { verb: 'attach', workflow: a, ...(flags.repo === undefined ? {} : { repo: flags.repo }) }) };
    case 'detach':
      return { handler: () => wire(factory, { verb: 'detach', workflow: a }) };
    case 'hire':
      return { handler: () => FACTORY_HIRE.handler({ factory, agent: a, step: flags.step ?? '' }) };
    case 'fire':
      return { handler: () => FACTORY_FIRE.handler({ factory, step: flags.step ?? '' }) };
    case 'schedule':
      return {
        handler: () =>
          FACTORY_SCHEDULE.handler({
            factory,
            workflow: a,
            cron: flags.cron ?? '',
            brief: flags.brief ?? '',
            ...(flags.tz === undefined ? {} : { tz: flags.tz }),
            ...(flags.repo === undefined ? {} : { repo: flags.repo }),
          }),
      };
    case 'unschedule':
      return { handler: () => FACTORY_UNSCHEDULE.handler({ factory, workflow: a }) };
    case 'trigger':
      return { handler: () => FACTORY_TRIGGER.handler({ factory, name: a, labelSelector: flags.labels ?? '', to: flags.to ?? '' }) };
    case 'untrigger':
      return { handler: () => FACTORY_UNTRIGGER.handler({ factory, name: a }) };
    case 'volume add':
      return {
        handler: () =>
          FACTORY_VOLUME_ADD.handler({
            factory,
            volume: a,
            ...(flags['claude-md'] === undefined ? {} : { claudeMd: flags['claude-md'] }),
            ...(flags.skills === undefined ? {} : { skills: flags.skills }),
          }),
      };
    case 'volume set':
      return {
        handler: () =>
          FACTORY_VOLUME_SET.handler({
            factory,
            volume: a,
            ...(flags['claude-md'] === undefined ? {} : { claudeMd: flags['claude-md'] }),
            ...(flags.skills === undefined ? {} : { skills: flags.skills }),
          }),
      };
    case 'volume rm':
      return { handler: () => FACTORY_VOLUME_RM.handler({ factory, path: a }) };
    case 'rm':
      return { handler: () => FACTORY_RM.handler({ factory }) };
    case 'revisions':
      return { handler: () => rewritten(factory, (spec) => ({ ...spec, revisions: a })) };
    case 'cost-line set':
      return {
        handler: () => rewritten(factory, (spec) => ({ ...spec, costLines: { ...(spec.costLines as object), [a]: Number(b) } })),
      };
    case 'cost-line rm':
      return {
        handler: () =>
          rewritten(factory, (spec) => {
            const { [a]: _gone, ...left } = (spec.costLines ?? {}) as Record<string, number>;
            return { ...spec, costLines: left };
          }),
      };
    case 'setting set':
    case 'setting rm':
      return {
        handler: () =>
          Effect.gen(function* () {
            const [harness = '', key = ''] = a.split('.');
            const set = verb === 'setting set';
            const value = yield* Effect.try({
              try: () => (set ? (JSON.parse(b) as unknown) : undefined),
              catch: () =>
                new Invalid({ message: `${b} is no JSON: a setting's value is JSON, as "french" or false. Nothing was changed.` }),
            });
            return yield* rewritten(factory, (spec) => {
              const settings = { ...(spec.harnessSettings as Record<string, Record<string, unknown>> | undefined) };
              const mine = { ...settings[harness] };
              if (set) mine[key] = value;
              else delete mine[key];
              if (Object.keys(mine).length) settings[harness] = mine;
              else delete settings[harness];
              const { harnessSettings: _held, ...rest } = spec;
              return Object.keys(settings).length ? { ...rest, harnessSettings: settings } : rest;
            });
          }),
      };
    default:
      return undefined;
  }
}
