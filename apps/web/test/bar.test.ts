/**
 * The frame's bar (src/lib/bar.ts), as tables: its address read and written, what a press shows or closes, what Open visits, what the
 * modal sheet is named by for it, and how it closes.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  BAR_NAMES,
  barOf,
  barOpens,
  barSearch,
  barValue,
  escapeDoes,
  focusGoesBack,
  inspects,
  nextBar,
  specStep,
  type Bar,
} from '../src/lib/bar.ts';

const HIRING: Bar = { kind: 'start', factory: 'hiring' };
const OTHER: Bar = { kind: 'start', factory: 'other' };
const RUN: Bar = { kind: 'run', run: 'abc' };
const REVIEW: Bar = { kind: 'step', run: 'abc', step: 'review' };
const SHIP: Bar = { kind: 'step', run: 'abc', step: 'ship' };
const SPEC: Bar = { kind: 'spec', from: 'repo', workflow: 'dev', step: 'review' };

describe("barOf, barValue and barSearch: a bar's address, read and written", () => {
  test('the address opens a bar only for a known kind with a name: anything else opens none', () => {
    for (const value of [undefined, '', 'start:', 'starts', 'run', 'factory', 'nope:x', ':hiring', 42, ['start:hiring'], null])
      assert.equal(barOf(value), undefined, `${JSON.stringify(value)} opens no bar`);
    assert.deepEqual(barOf('start:hiring'), HIRING);
    assert.deepEqual(barOf('start:a:b'), { kind: 'start', factory: 'a:b' });
  });
  test('a start names the workflow picked after the factory, and reads back whole', () => {
    assert.deepEqual(barOf('start:nemia/factory:build'), { kind: 'start', factory: 'nemia', workflow: 'factory:build' });
    assert.equal(barValue({ kind: 'start', factory: 'nemia', workflow: 'factory:build' }), 'start:nemia/factory:build');
    assert.deepEqual(barOf('start:nemia'), { kind: 'start', factory: 'nemia' });
    assert.equal(barOf('start:nemia/'), undefined);
  });
  test('the bare word start opens the start of a run in no factory yet, which asks for one, and no other kind is a bare word', () => {
    const ASKING: Bar = { kind: 'start', factory: null };
    assert.deepEqual(barOf('start'), ASKING);
    assert.equal(barValue(ASKING), 'start');
    assert.deepEqual(barOf(barValue(ASKING)), ASKING);
    for (const value of ['starts', 'run', 'factory', 'step', 'spec', 'state', 'start:', 'Start', ' start'])
      assert.equal(barOf(value), undefined, `${value} opens no bar`);
    assert.equal(inspects(ASKING), false, 'a press beside it closes it not');
    assert.equal(barOpens(ASKING), null, 'it has no page');
    assert.deepEqual(nextBar(ASKING, HIRING), HIRING, 'the start in a factory is another bar');
    assert.equal(nextBar(ASKING, ASKING), undefined);
  });
  test("the bare word gauges opens the machine's gauges, and gauges with a name opens none", () => {
    const GAUGES: Bar = { kind: 'gauges' };
    assert.deepEqual(barOf('gauges'), GAUGES);
    assert.equal(barValue(GAUGES), 'gauges');
    assert.deepEqual(barOf(barValue(GAUGES)), GAUGES);
    for (const value of ['gauges:', 'gauges:x', 'Gauges', 'gauge']) assert.equal(barOf(value), undefined, `${value} opens no bar`);
    assert.equal(barOpens(GAUGES), null, 'it has no page');
    assert.equal(nextBar(GAUGES, GAUGES), undefined, 'pressing the bottom bar again closes it');
    assert.deepEqual(nextBar(GAUGES, HIRING), HIRING);
  });
  test('the bare word waiting opens the runs waiting on you, and waiting with a name opens none', () => {
    const WAITING: Bar = { kind: 'waiting' };
    assert.deepEqual(barOf('waiting'), WAITING);
    assert.equal(barValue(WAITING), 'waiting');
    assert.deepEqual(barOf(barValue(WAITING)), WAITING);
    for (const value of ['waiting:', 'waiting:x', 'Waiting', 'waitings', 'wait'])
      assert.equal(barOf(value), undefined, `${value} opens no bar`);
    assert.equal(barOpens(WAITING), null, 'it has no page: each row opens its run');
    assert.equal(inspects(WAITING), true, 'a press on the empty canvas closes it');
    assert.equal(nextBar(WAITING, WAITING), undefined, 'pressing the bell again closes it');
    assert.deepEqual(nextBar(WAITING, { kind: 'gauges' }), { kind: 'gauges' });
  });
  test('a token is token:<name> with its whole name, and token-new is the new-token form', () => {
    for (const name of ['owner-operator', 'a:b/c']) {
      const TOKEN: Bar = { kind: 'token', name };
      assert.equal(barValue(TOKEN), `token:${name}`);
      assert.deepEqual(barOf(barValue(TOKEN)), TOKEN);
      assert.equal(barOpens(TOKEN), null, 'it has no page');
      assert.equal(inspects(TOKEN), true);
    }
    const NEW: Bar = { kind: 'newToken' };
    assert.deepEqual(barOf('token-new'), NEW);
    assert.equal(barValue(NEW), 'token-new');
    assert.equal(barOpens(NEW), null);
    assert.equal(inspects(NEW), false, 'a press beside the form closes it not');
    for (const value of ['token:', 'token', 'token-new:x', 'Token-new']) assert.equal(barOf(value), undefined, `${value} opens no bar`);
  });
  test("a run's address names the run, and a step's names its run up to the first slash and the step after it", () => {
    assert.deepEqual(barOf('run:abc'), RUN);
    assert.deepEqual(barOf('step:abc/review'), REVIEW);
    assert.deepEqual(barOf('step:abc/a/b'), { kind: 'step', run: 'abc', step: 'a/b' }, 'a run id holds no slash; a step keeps its own');
    assert.deepEqual(barOf('step:abc/x:y'), { kind: 'step', run: 'abc', step: 'x:y' });
    for (const value of ['run:', 'run:a/b', 'step:abc', 'step:/x', 'step:abc/', 'step:', 'inspect:abc'])
      assert.equal(barOf(value), undefined, `${value} opens no bar`);
  });
  test("a factory's address opens no bar: the factory's side sheet is retired with the Factories canvas that pressed it", () => {
    for (const value of ['factory:hiring', 'factory:a/b', 'factory:']) assert.equal(barOf(value), undefined, `${value} opens no bar`);
  });
  test("a workflow's step's address names where the workflow is read from, the workflow up to the next slash and the step after it", () => {
    assert.deepEqual(barOf('spec:repo/dev/review'), SPEC);
    assert.deepEqual(barOf('spec:user/mine/plan'), { kind: 'spec', from: 'user', workflow: 'mine', step: 'plan' });
    assert.deepEqual(barOf('spec:user/w/a/b:c'), { kind: 'spec', from: 'user', workflow: 'w', step: 'a/b:c' }, 'a step keeps its own');
    assert.deepEqual(
      barOf('spec:factory/dev/draft'),
      { kind: 'spec', from: 'factory', workflow: 'dev', step: 'draft' },
      "a factory's own workflow, by its origin",
    );
    for (const value of [
      'spec:other/dev/review',
      'spec:repo/dev',
      'spec:repo//review',
      'spec:repo/dev/',
      'spec:/dev/review',
      'spec:repo',
      'spec:',
    ])
      assert.equal(barOf(value), undefined, `${value} opens no bar`);
  });
  test("REFUSED: a machine's state opens no bar, retired with the Machines page that pressed it", () => {
    for (const value of ['state:lifecycle/input-required', 'state:m/a/b:c']) assert.equal(barOf(value), undefined, `${value} opens no bar`);
  });
  test('a bar written to the address reads back as the same bar', () => {
    for (const value of [
      'start:hiring',
      'start:a:b',
      'run:abc',
      'step:abc/review',
      'step:abc/a/b',
      'step:abc/x:y',
      'spec:repo/dev/review',
      'spec:user/w/a/b:c',
    ])
      assert.equal(barValue(barOf(value)!), value);
    assert.deepEqual(barOf(barValue(OTHER)), OTHER);
  });
  test("the root's search keeps a well-formed bar and nothing else, so the routes' own keys are theirs", () => {
    assert.deepEqual(barSearch({ bar: 'start:x', factory: 'y', step: 'z' }), { bar: 'start:x' });
    assert.deepEqual(barSearch({ bar: 'bogus' }), {});
    assert.deepEqual(barSearch({ bar: 7 }), {});
    assert.deepEqual(barSearch({}), {});
    assert.deepEqual(barSearch({ bar: 'step:r/s', step: 's' }), { bar: 'step:r/s' });
  });
});

describe('barOpens: what Open visits', () => {
  test("REFUSED: Open visits a workflow's step's page in the place the page under the bar is read in, never the step of another folder", () => {
    const page = { to: '/workflows/$from/$workflow/$step', params: { from: 'repo', workflow: 'dev', step: 'review' } };
    assert.deepEqual(barOpens(SPEC, { factory: 'pipao', repo: '/r' }), { ...page, search: { factory: 'pipao', repo: '/r' } });
    assert.deepEqual(barOpens(SPEC), { ...page, search: {} }, 'with no place, none rides along');
    assert.deepEqual(barOpens(RUN, { factory: 'pipao' }), { to: '/runs/$runId', params: { runId: 'abc' } }, "a run's page reads no place");
  });
  test("Open visits a run's page for a run, the step's session for a step, and nothing for the start of a run", () => {
    assert.deepEqual(barOpens(RUN), { to: '/runs/$runId', params: { runId: 'abc' } });
    assert.deepEqual(barOpens(REVIEW), { to: '/runs/$runId/steps/$step', params: { runId: 'abc', step: 'review' } });
    assert.equal(barOpens(HIRING), null);
  });
});

describe('nextBar, specStep and inspects: what a press shows or closes', () => {
  test('pressing what the bar shows closes it, and pressing anything else shows that', () => {
    assert.equal(nextBar(HIRING, { ...HIRING }), undefined);
    assert.deepEqual(nextBar(HIRING, OTHER), OTHER, 'the same kind for another factory switches, not closes');
    assert.deepEqual(nextBar(undefined, HIRING), HIRING);
  });
  test('pressing the step the bar shows closes it, and another step, the run or another kind switches it', () => {
    assert.equal(nextBar(REVIEW, { ...REVIEW }), undefined);
    assert.equal(nextBar(RUN, { ...RUN }), undefined);
    assert.deepEqual(nextBar(REVIEW, SHIP), SHIP, 'another step of the same run');
    assert.deepEqual(nextBar(REVIEW, { ...REVIEW, run: 'xyz' }), { ...REVIEW, run: 'xyz' }, 'the same step of another run');
    assert.deepEqual(nextBar(RUN, REVIEW), REVIEW);
    assert.deepEqual(nextBar(REVIEW, RUN), RUN);
    assert.deepEqual(nextBar({ kind: 'start', factory: 'abc' }, RUN), RUN, 'another kind of the same name');
  });
  test("pressing the workflow's step the bar shows closes it, and another step, the same step of another workflow or a run's step switches it", () => {
    assert.equal(nextBar(SPEC, { ...SPEC }), undefined);
    const implement: Bar = { ...SPEC, step: 'implement' };
    assert.deepEqual(nextBar(SPEC, implement), implement, 'another step of the same workflow');
    const elsewhere: Bar = { ...SPEC, workflow: 'other' };
    assert.deepEqual(nextBar(SPEC, elsewhere), elsewhere, 'the same step of another workflow');
    const mine: Bar = { ...SPEC, from: 'user' };
    assert.deepEqual(nextBar(SPEC, mine), mine, 'the same workflow and step, read from yours');
    const ran: Bar = { kind: 'step', run: 'dev', step: 'review' };
    assert.deepEqual(nextBar(SPEC, ran), ran, "a run's step of the same name");
  });
  test("a workflow's canvas and its Build read the step the bar shows of that workflow alone: not another's, nor yours of the same name", () => {
    assert.equal(specStep(SPEC, 'repo', 'dev'), 'review');
    assert.equal(specStep(SPEC, 'user', 'dev'), null, 'yours, of the same name');
    assert.equal(specStep(SPEC, 'repo', 'other'), null, 'another workflow');
    assert.equal(specStep({ kind: 'step', run: 'dev', step: 'review' }, 'repo', 'dev'), null, "a run's step");
    assert.equal(specStep(undefined, 'repo', 'dev'), null, 'no bar');
  });
  test('a press on the empty canvas closes only what a canvas inspects: never the start of a run, whose brief it would lose', () => {
    assert.equal(inspects(RUN), true);
    assert.equal(inspects(REVIEW), true);
    assert.equal(inspects(SPEC), true);
    assert.equal(inspects(HIRING), false);
    assert.equal(inspects(undefined), false);
  });
});

describe('escapeDoes and focusGoesBack: how the bar closes, and where the focus goes', () => {
  test('Escape closes the bar, unless something else took it, it ends a composition, or it leaves a field that holds text', () => {
    const key = { defaultPrevented: false, isComposing: false, fieldText: null };
    assert.equal(escapeDoes(key), 'close');
    assert.equal(escapeDoes({ ...key, fieldText: '' }), 'close', 'an empty field loses nothing');
    assert.equal(escapeDoes({ ...key, fieldText: 'a brief' }), 'leave');
    assert.equal(escapeDoes({ ...key, defaultPrevented: true }), 'ignore', 'a menu or a modal closed on it');
    assert.equal(escapeDoes({ ...key, isComposing: true, fieldText: 'a' }), 'ignore');
  });
  test("REFUSED: the bar's close gives the focus back only while it still holds it, never once the focus left it for the page", () => {
    assert.equal(focusGoesBack({ left: false, now: 'in' }), true, 'Escape or Close pressed in the bar');
    assert.equal(focusGoesBack({ left: false, now: 'nothing' }), true, 'what held the focus inside the bar went with it');
    assert.equal(focusGoesBack({ left: true, now: 'nothing' }), false, 'a press on the empty drawing took the focus off');
    assert.equal(focusGoesBack({ left: false, now: 'out' }), false, 'something on the page took the focus');
    assert.equal(focusGoesBack({ left: true, now: 'out' }), false);
  });
});

describe("BAR_NAMES: the sheet's name for each kind of bar", () => {
  test('each kind of bar names its modal sheet, each by a name of its own', () => {
    const names = Object.values(BAR_NAMES);
    assert.equal(names.length, 8, 'start, run, step, spec, gauges, waiting, token and newToken');
    assert.ok(
      names.every((name) => name.trim() !== ''),
      'no kind is named by nothing',
    );
    assert.equal(new Set(names).size, names.length, 'no two kinds share a name');
  });
});
