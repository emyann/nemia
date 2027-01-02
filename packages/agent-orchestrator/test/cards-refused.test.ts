/**
 * A card a step lists that its factory would not take, told on the stage (`story.ts`): a label value the factory does not take for its
 * key, a workflow it does not attach, a file the run's own card does not carry, or an edit of a card written since the step read it,
 * leaves the step unsigned and
 * continues it in its own session, before a person sees the gate; a value the factory stops taking after the sign-off is recorded
 * `refused` on that card alone, and a card written after it `written` with the version it stands at, the rest of the list is carried out,
 * and the run goes on to its end.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { addFactoryAt, cardNames, cardText, factoryText, plantCard, plantFactory, rewriteRun, runRecord } from '../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { advanceRun, approveRun, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { CardDoor } from '../src/cards/cards.store.ts';
import { CardName } from '../src/inbox/inbox.model.ts';
import { parseInboxCard } from '../src/inbox/index.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-cards-refused-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main, engineOf, env: ENV });

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { changes: { 'x-shape': 'changes' } },
  required: ['changes'],
  additionalProperties: false,
});

/** A repository with the workflow `act`: a gated `plan`, and the card node `act` on its changes. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'act');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'plan.md'),
    '---\nkind: step\nplace: git\ngate: true\nproduces: plan\noutput: plan.schema.json\n---\nplan it\n',
  );
  fs.writeFileSync(path.join(dir, 'plan.schema.json'), SCHEMA);
  fs.writeFileSync(path.join(dir, 'act.md'), '---\nkind: card\nplace: git\nforEach: plan.changes\n---\nact on them\n');
  return repo;
};

/** The factory `name`, which takes only `work` of the values given for that key; any value where none is given. */
const factory = (name: string, work?: readonly string[]) => {
  if (factoryText(ROOT, name) === null) addFactoryAt(ROOT, { name, volumes: [] });
  const { labelValues: _was, ...rest } = JSON.parse(factoryText(ROOT, name) ?? '{}') as Record<string, unknown>;
  plantFactory(ROOT, name, JSON.stringify({ volumes: [], ...rest, ...(work === undefined ? {} : { labelValues: { work } }) }));
  return name;
};

/** Files the card `name` of the factory `of`, labelled `work: <work>`. */
const filed = (name: string, of: string, work: string) => {
  plantCard(ROOT, name, `---\nfactory: ${of}\nlabels:\n  work: ${work}\n---\nOld body.\n`);
  return name;
};

const versionOf = (name: string) =>
  stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      return String((yield* (yield* CardDoor).cards.revision(CardName.read(name))) ?? 0);
    }),
  );

const create = (name: string, labels: string[] = [], files: string[] = []) => ({
  kind: 'Card',
  action: 'create',
  name,
  resourceVersion: null,
  body: `Do ${name}.\n`,
  labels,
  files,
});

const patch = async (name: string, labels: string[]) => ({
  kind: 'Card',
  action: 'patch',
  name,
  resourceVersion: await versionOf(name),
  body: null,
  labels,
  files: [],
});

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
const step = (id: string, name: string) => runRecord(ROOT, id).steps[name];
const approve = (id: string) => stage.runWith(stage.board().e, approveRun(id, 'plan'));

/** A run of the factory `of` whose plan signed off with `changes`, before the pass that reads it. */
const signed = async (of: string, changes: readonly unknown[]) => {
  const repo = aRepo();
  const run = await stage.runPlaced(startRun({ brief: 'act on them', repo, workflowDir: path.join(repo, 'workflows', 'act') }));
  assert.deepEqual((await pass(run.id)).filed, ['plan']);
  rewriteRun(ROOT, { ...runRecord(ROOT, run.id), factory: of });
  stage.board().settle(`${run.id}-plan`, 'succeeded', { outcome: 'done', summary: 'planned', artifacts: [], needs: null, changes });
  return run.id;
};

/** The causes of the tries behind the plan's current one: `signoff` once its session was asked to mend its closeout. */
const askedAgain = (id: string) => step(id, 'plan')?.tries?.map((t) => t.cause) ?? [];

/** What the plan's current try was told. */
const told = (id: string) => {
  const taskId = step(id, 'plan')?.taskId;
  return JSON.stringify(stage.board().specs.find((spec) => spec.id === taskId));
};

/** The cards the run's node filed. */
const cardsOf = (id: string) => cardNames(ROOT).filter((name) => name.startsWith(`${id}-act-`));

const labelsOf = (name: string) => parseInboxCard(`${name}.md`, cardText(ROOT, name) ?? '').labels;

/** What the node's record says it did to each card. */
const sentOf = (id: string) => {
  const sent = step(id, 'act')?.sent;
  assert.ok(sent && 'cards' in sent, 'the node finished its list');
  return sent.cards;
};

describe('a label value its factory does not take is refused as the step that lists it signs off', () => {
  test('of a card to file: the step is asked again, told the field, the card, the label and the values', async () => {
    const id = await signed(factory('strict', ['feature', 'fix']), [create('good', ['work=fix']), create('bad', ['work=chore'])]);
    await pass(id);
    assert.deepEqual(askedAgain(id), ['signoff']);
    for (const fact of ['changes', 'bad', 'work=chore', 'feature', 'fix']) assert.ok(told(id).includes(fact), fact);
    assert.ok(!told(id).includes('card good'), 'a card the factory takes is not named');
    assert.deepEqual(cardsOf(id), []);
  });
  test('of a card to edit', async () => {
    const of = factory('strict', ['feature', 'fix']);
    const id = await signed(of, [await patch(filed('edited-a1', of, 'fix'), ['work=chore'])]);
    await pass(id);
    assert.deepEqual(askedAgain(id), ['signoff']);
  });
  test('approved before a pass judged the list, the approval is refused', async () => {
    const id = await signed(factory('strict', ['feature', 'fix']), [create('bad', ['work=chore'])]);
    await assert.rejects(approve(id), (err: Error & { details?: { causes?: { reason: string }[] } }) => {
      assert.deepEqual(
        err.details?.causes?.map((c) => c.reason),
        ['NotWaiting'],
      );
      return true;
    });
    await pass(id);
    assert.deepEqual(askedAgain(id), ['signoff']);
  });
});

/** The factory `name`, attaching `workflows`. */
const attaching = (name: string, workflows: readonly string[]) => {
  factory(name);
  plantFactory(ROOT, name, JSON.stringify({ ...(JSON.parse(factoryText(ROOT, name) ?? '{}') as object), workflows }));
  return name;
};

describe('a workflow its factory does not attach is refused, and one it attaches is taken', () => {
  test('as the step signs off: it is asked again, told the card, its workflow and those the factory attaches', async () => {
    const of = attaching('routed', ['quick', 'triage']);
    const id = await signed(of, [create('good'), { ...create('bad'), workflow: 'deploy' }]);
    await pass(id);
    assert.deepEqual(askedAgain(id), ['signoff']);
    for (const fact of ['changes', 'bad', 'deploy', 'quick', 'triage']) assert.ok(told(id).includes(fact), fact);
  });
  test('detached after the sign-off: its card alone is refused, and the other is filed for its own', async () => {
    const of = attaching('routed', ['quick', 'triage']);
    const id = await signed(of, [
      { ...create('kept'), workflow: 'quick' },
      { ...create('lost'), workflow: 'triage' },
    ]);
    await pass(id);
    assert.deepEqual(askedAgain(id), []);
    attaching('routed', ['quick']);
    await approve(id);
    await pass(id);
    assert.deepEqual(
      sentOf(id).map(({ act }) => act),
      ['create', 'refused'],
    );
    assert.equal(parseInboxCard('kept.md', cardText(ROOT, `${id}-act-kept`) ?? '').workflow, 'quick');
  });
});

/** The card `name` written by hand, its body `Written by hand.`. */
const writtenByHand = (name: string) => plantCard(ROOT, name, (cardText(ROOT, name) ?? '').replace('Old body.', 'Written by hand.'));

describe('REFUSED: an edit of a card written since the step read it', () => {
  test('as the step signs off: it is asked again, told the card and the version it stands at, and nothing is filed or written', async () => {
    const of = factory('strict', ['feature', 'fix']);
    const name = filed('stale-d4', of, 'fix');
    const stale = await patch(name, ['work=feature']);
    writtenByHand(name);
    const text = cardText(ROOT, name);
    const now = await versionOf(name);
    assert.notEqual(now, stale.resourceVersion);
    const inbox = cardNames(ROOT);
    const id = await signed(of, [stale]);
    await pass(id);
    assert.deepEqual(askedAgain(id), ['signoff']);
    for (const fact of [name, `resourceVersion ${stale.resourceVersion}`, `resourceVersion ${now}`])
      assert.ok(told(id).includes(fact), fact);
    assert.deepEqual(cardNames(ROOT), inbox);
    assert.equal(cardText(ROOT, name), text);
  });
  test('with a label value its factory does not take: one refusal says both', async () => {
    const of = factory('strict', ['feature', 'fix']);
    const name = filed('stale-e5', of, 'fix');
    const stale = await patch(name, ['work=chore']);
    writtenByHand(name);
    const now = await versionOf(name);
    const id = await signed(of, [stale]);
    await pass(id);
    for (const fact of ['work=chore', `resourceVersion ${now}`]) assert.ok(told(id).includes(fact), fact);
  });
  test('while the gate waits: the card is left as written, with the version it stands at, and no card is filed', async () => {
    const of = factory('strict', ['feature', 'fix']);
    const name = filed('stale-f6', of, 'fix');
    const id = await signed(of, [await patch(name, ['work=feature'])]);
    await pass(id);
    assert.deepEqual(askedAgain(id), []);
    writtenByHand(name);
    const text = cardText(ROOT, name);
    const now = await versionOf(name);
    const inbox = cardNames(ROOT);
    await approve(id);
    await pass(id);
    assert.deepEqual(
      sentOf(id).map(({ card, act }) => [card, act]),
      [[name, 'written']],
    );
    assert.ok(sentOf(id)[0]?.message?.includes(`resourceVersion ${now}`));
    assert.deepEqual(cardNames(ROOT), inbox);
    assert.equal(cardText(ROOT, name), text);
  });
});

describe('a list the factory takes waits at its gate, and is carried out once approved', () => {
  test.each([
    { what: 'a value the factory takes', of: () => factory('strict', ['feature', 'fix']), label: 'work=fix' },
    { what: 'a key the factory names no value for', of: () => factory('strict', ['feature', 'fix']), label: 'area=anything' },
    { what: 'a factory that restricts no label', of: () => factory('open'), label: 'work=chore' },
  ])('$what', async ({ of, label }) => {
    const id = await signed(of(), [create('a', [label])]);
    await pass(id);
    assert.deepEqual(askedAgain(id), []);
    await approve(id);
    await pass(id);
    assert.deepEqual(cardsOf(id), [`${id}-act-a`]);
  });
  test('an edit is judged by the labels it changes, never by a value that stands on the card', async () => {
    const of = factory('strict', ['feature', 'fix']);
    const id = await signed(of, [await patch(filed('standing-b2', of, 'chore'), ['work=chore', 'area=cli'])]);
    await pass(id);
    assert.deepEqual(askedAgain(id), []);
    await approve(id);
    await pass(id);
    assert.deepEqual(labelsOf('standing-b2'), { work: 'chore', area: 'cli' });
  });
});

describe('a value the factory stops taking after the sign-off is refused on its card alone', () => {
  test('the other cards are filed and edited, the refused ones are recorded with why, and the run ends', async () => {
    const of = factory('narrowed', ['feature', 'fix', 'docs']);
    const edited = filed('late-c3', of, 'fix');
    const id = await signed(of, [
      create('first', ['work=fix']),
      create('bad', ['work=docs']),
      await patch(edited, ['work=docs']),
      create('last', ['work=feature']),
    ]);
    await pass(id);
    assert.deepEqual(askedAgain(id), []);
    factory('narrowed', ['feature', 'fix']);
    await approve(id);
    const run = runRecord(ROOT, id);
    const stuck = { taskId: null, refused: { message: 'refused by an earlier pass', at: new Date().toISOString() } };
    rewriteRun(ROOT, { ...run, steps: { ...run.steps, act: stuck } });
    await pass(id);
    assert.deepEqual(
      sentOf(id).map(({ card, act }) => [card, act]),
      [
        [`${id}-act-first`, 'create'],
        [`${id}-act-bad`, 'refused'],
        [edited, 'refused'],
        [`${id}-act-last`, 'create'],
      ],
    );
    assert.ok(sentOf(id)[1]?.message?.includes('work=docs'));
    assert.deepEqual(cardsOf(id), [`${id}-act-first`, `${id}-act-last`]);
    assert.deepEqual(labelsOf(edited), { work: 'fix' });
    assert.equal(step(id, 'act')?.refused, undefined);
    assert.equal((await pass(id)).status, 'succeeded');
  });
});
