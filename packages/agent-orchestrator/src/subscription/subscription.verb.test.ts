/**
 * `nemia apply -f subscription.yaml` and `nemia delete subscriptions/<name>` over an engine of the test's: a long-lived task
 * given a subscription from the
 * feed's end, its command line read, and each refusal — a task never filed, one not long-lived, one settled, a name taken, a name that is
 * none, a selector the feed's grammar refuses, a flag retired with the wake words, minutes not above zero, and Nemia's own name given or
 * taken away by hand. A store of its own at `ROOT`, given as `ENV`.
 */
import { storeGiven } from '../../test/config-given.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Schema } from 'effect';
import { feedCursorText } from '../feed/index.ts';
import { appendFeed, feedEnd } from '../../test/feed-sync.ts';
import type { TaskView } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { SUBSCRIBE, UNSUBSCRIBE } from './subscription.verb.ts';
import { dropSubscription, listSubscriptions, putSubscription, readDelivery, writeDelivery } from './subscription.store.ts';
import { DEFAULT_SELECTORS } from './subscription.ts';
import { engineOf, runWith } from '../runtime-client.ts';
import type { Env } from '../config/config.store.ts';

const ROOT = scratch('wf-subscribe-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };

/** The tasks the engine has filed, each by its state as the runtime folds it. */
const TASKS: Record<string, Partial<TaskView['state']>> = {
  nemia: { filedAt: '2026-10-05T10:00:00.000Z', restartPolicy: 'Always', settled: null },
  job: { filedAt: '2026-10-05T10:00:00.000Z', settled: null },
  ended: { filedAt: '2026-10-05T10:00:00.000Z', restartPolicy: 'Always', settled: 'stopped' },
};

/** An engine whose `view` answers `TASKS`, and a task never filed with no `filedAt`, as the fold of an empty journal has none. */
const e = {
  ...engineOf(testEngine().layer),
  view: (id: string) => Effect.succeed({ id, phase: 'pending', state: { settled: null, ...TASKS[id] } } as unknown as TaskView),
};

/** The input a subscribe's words stand for: `<name> <task>`, each `-l <selector>`, `--digest-every <minutes>` and `--agent <agent>`. */
const inputOf = (argv: readonly string[]) => {
  const [name = '', task = '', ...rest] = argv;
  const selectors: string[] = [];
  let digestEvery: number | undefined;
  let agent: string | undefined;
  for (let at = 0; at < rest.length; at++) {
    if (rest[at] === '-l') selectors.push(rest[++at] ?? '');
    else if (rest[at] === '--digest-every') digestEvery = Number(rest[++at]);
    else if (rest[at] === '--agent') agent = rest[++at];
  }
  return {
    name,
    task,
    ...(selectors.length ? { selectors } : {}),
    ...(digestEvery === undefined ? {} : { digestEvery }),
    ...(agent === undefined ? {} : { agent }),
  };
};

/** The words `argv` stand for, decoded through the entry's `input` and handed to its handler over `e`. */
const typed = async <D extends object>(command: typeof SUBSCRIBE | typeof UNSUBSCRIBE, argv: string[]) => {
  if (command === UNSUBSCRIBE) return (await runWith(e, storeGiven(ROOT, ENV)(UNSUBSCRIBE.handler({ name: argv[0] ?? '' })) as never)) as D;
  const handled = SUBSCRIBE.handler(Schema.decodeUnknownSync(SUBSCRIBE.input)(inputOf(argv)));
  return (await runWith(e, storeGiven(ROOT, ENV)(handled) as never)) as D;
};

/** What `f` refuses with, at exit 2: its kind and its `details`, never its words. */
const refusedBy = async (f: () => Promise<unknown>) => {
  try {
    await f();
  } catch (err) {
    assert.equal((err as { exitCode?: number }).exitCode, 2, String(err));
    const { _tag, details } = err as { _tag: string; details: unknown };
    return { _tag, details };
  }
  assert.fail('no refusal');
};

const fromEnd = () => feedCursorText(feedEnd(ROOT));

/** `args` as the api hands them over, a body read, handed to the handler over `e`. */
const handed = async <D extends object>(args: Record<string, unknown>) =>
  (await runWith(e, storeGiven(ROOT, ENV)(SUBSCRIBE.handler(args as never)) as never)) as D;

describe("nemia apply -f subscription.yaml and unsubscribe: a long-lived task subscribed from the feed's end, by the default or its own selectors, an agent, and taken away", () => {
  test("a long-lived task is subscribed from the feed's end, told by the default selector every 60 minutes unless told otherwise", async () => {
    appendFeed(ROOT, [{ at: '2026-10-05T10:00:00.000Z', run: 'r-1', word: 'running' }]);
    const asked = await typed<{ name: string; subscription: object }>(SUBSCRIBE, ['watch', 'nemia']);
    assert.deepEqual(asked, {
      name: 'watch',
      subscription: { task: 'nemia', selectors: [...DEFAULT_SELECTORS], digestEvery: 60, from: fromEnd() },
    });
    await typed(SUBSCRIBE, ['own', 'nemia', '-l', 'reason=CheckPassed', '-l', 'agent=ada,type=Warning', '--digest-every', '15']);
    assert.deepEqual(listSubscriptions(ROOT).find((s) => s.name === 'own')?.subscription, {
      task: 'nemia',
      selectors: ['reason=CheckPassed', 'agent=ada,type=Warning'],
      digestEvery: 15,
      from: fromEnd(),
    });
    const former = await typed<{ hints?: string[] }>(SUBSCRIBE, ['former', 'nemia', '-l', 'reason=NeedsHuman']);
    assert.ok(
      former.hints?.some((hint) => hint.includes('NeedsHuman')),
      'a former word is answered with what it says now',
    );
    await typed(UNSUBSCRIBE, ['watch']);
    await typed(UNSUBSCRIBE, ['own']);
    await typed(UNSUBSCRIBE, ['former']);
  });
  test('a selectors list given empty comes to the default, never to an empty filter that takes every line of the feed', async () => {
    const put = await handed<{ subscription: { selectors: string[] } }>({ name: 'blank', task: 'nemia', selectors: [] });
    assert.deepEqual(
      put.subscription.selectors,
      [...DEFAULT_SELECTORS],
      'the api takes a list sent empty, and this is the door against it',
    );
    assert.deepEqual(
      listSubscriptions(ROOT).find((s) => s.name === 'blank')?.subscription.selectors,
      [...DEFAULT_SELECTORS],
      'and the file holds the default, not []',
    );
    await typed(UNSUBSCRIBE, ['blank']);
  });
  test('a subscription given an agent is scoped by it; REFUSED: an agent that is no name, before anything is put', async () => {
    await typed(SUBSCRIBE, ['scoped', 'nemia', '--agent', 'nemia']);
    assert.deepEqual(listSubscriptions(ROOT).find((s) => s.name === 'scoped')?.subscription.scope, { agent: 'nemia' });
    await typed(UNSUBSCRIBE, ['scoped']);
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['n', 'nemia', '--agent', 'not/an-agent'])), {
      _tag: 'Invalid',
      details: { kind: 'Subscription', name: 'n', causes: [{ reason: 'FieldValueInvalid', field: 'payload.agent' }] },
    });
    assert.deepEqual(listSubscriptions(ROOT), [], 'nothing put');
  });
  test("an unsubscribe removes the subscription, not its deliverer's file; a name with none is refused, naming nemia apply -f subscription.yaml", async () => {
    await typed(SUBSCRIBE, ['gone', 'nemia']);
    writeDelivery(ROOT, 'gone', { of: { task: 'nemia', from: 'f0' }, cursor: 'f0', digest: [] });
    assert.deepEqual(await typed(UNSUBSCRIBE, ['gone']), { name: 'gone' });
    assert.equal(readDelivery(ROOT, 'gone')?.cursor, 'f0', "the deliverer's file is its own to drop");
    assert.deepEqual(listSubscriptions(ROOT), []);
    assert.deepEqual(await refusedBy(() => typed(UNSUBSCRIBE, ['gone'])), {
      _tag: 'NotFound',
      details: { kind: 'Subscription', name: 'gone' },
    });
  });
});

describe('REFUSED: nemia apply -f subscription.yaml and unsubscribe refuse what they cannot put, by name, before anything is put', () => {
  test('a dry run answers what the put would and puts nothing; the engine refuses a task as without it', async () => {
    appendFeed(ROOT, [{ at: '2026-10-05T10:00:00.000Z', run: 'r-1', word: 'running' }]);
    const dry = await handed<{ name: string; subscription: object }>({ name: 'dry', task: 'nemia', dryRun: true });
    assert.equal(dry.name, 'dry');
    assert.deepEqual(dry.subscription, { task: 'nemia', selectors: [...DEFAULT_SELECTORS], digestEvery: 60, from: fromEnd() });
    assert.equal(
      listSubscriptions(ROOT).some((s) => s.name === 'dry'),
      false,
    );
    for (const task of ['job', 'ended']) {
      const real = await refusedBy(() => handed({ name: 'dry', task }));
      assert.deepEqual(await refusedBy(() => handed({ name: 'dry', task, dryRun: true })), real);
    }
  });

  test('REFUSED: a task never filed, one not long-lived and one settled, each naming how a long-lived task is filed', async () => {
    const subscription = (reason: string, field: string) => ({ kind: 'Subscription', name: 'a', causes: [{ reason, field }] });
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['a', 'nowhere'])), {
      _tag: 'NotFound',
      details: subscription('FieldValueNotFound', 'payload.task'),
    });
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['a', 'job'])), {
      _tag: 'Invalid',
      details: subscription('FieldValueInvalid', 'payload.task'),
    });
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['a', 'ended'])), {
      _tag: 'Conflict',
      details: subscription('SessionEnded', 'payload.task'),
    });
    assert.deepEqual(listSubscriptions(ROOT), [], 'nothing put');
  });
  test('REFUSED: a name taken, a name that is none, a selector the feed has no key for and minutes not above zero, before anything is put', async () => {
    await typed(SUBSCRIBE, ['taken', 'nemia']);
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['taken', 'nemia'])), {
      _tag: 'AlreadyExists',
      details: { kind: 'Subscription', name: 'taken' },
    });
    const invalid = (name: string, field: string) => ({
      _tag: 'Invalid',
      details: { kind: 'Subscription', name, causes: [{ reason: 'FieldValueInvalid', field }] },
    });
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['../up', 'nemia'])), invalid('../up', 'metadata.name'));
    assert.deepEqual(await refusedBy(() => typed(UNSUBSCRIBE, ['../up'])), invalid('../up', 'metadata.name'));
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['n', 'nemia', '-l', 'message=boom'])), invalid('n', 'payload.selectors'));
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['n', 'nemia', '-l', ' '])), invalid('n', 'payload.selectors'));
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['n', 'nemia', '--digest-every', '0'])), invalid('n', 'payload.digestEvery'));
    await typed(UNSUBSCRIBE, ['taken']);
  });
  test("REFUSED: the name nemia, Nemia's own, given or taken away by hand, naming the binding that turns her on; her keeper's stays", async () => {
    const reserved = {
      _tag: 'Conflict',
      details: { kind: 'Subscription', name: 'nemia', causes: [{ reason: 'Reserved', field: 'metadata.name' }] },
    };
    assert.deepEqual(await refusedBy(() => typed(SUBSCRIBE, ['nemia', 'nemia'])), reserved);

    assert.deepEqual(listSubscriptions(ROOT), [], 'nothing put');
    putSubscription(ROOT, 'nemia', { task: 'nemia', selectors: [...DEFAULT_SELECTORS], digestEvery: 1440, from: 'f0' });
    assert.deepEqual(await refusedBy(() => typed(UNSUBSCRIBE, ['nemia'])), reserved);
    assert.deepEqual(
      listSubscriptions(ROOT).map((s) => s.name),
      ['nemia'],
    );
    dropSubscription(ROOT, 'nemia');
  });
});
