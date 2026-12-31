/**
 * The things the landing does one at a time, in every order its hooks' steps can take: the landing's slot (`landing/slot.ts`), and the
 * locks by name of a base and of a checkout (`landing/in-turn.ts`). The real functions are asked by hooks that wait where production
 * waits, at the api, GitHub and git, and each search is first shown to find the bug it is for. What a hook does between is a stand-in
 * here: the hooks themselves are driven whole, one order each, by `land.boundary.test.ts` and `programs.boundary.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { exploreOrders } from '@emyann/tsverify/lifecycle';
import type { Nemia } from '@nemia/sdk';
import { slotFor } from '../programs/github/github.ts';
import { type Here, within } from '../programs/landing/here.ts';
import { inTurn } from '../programs/landing/in-turn.ts';
import type { ServedRun } from '../programs/landing/served.ts';
import { slotAmong } from '../programs/landing/slot.ts';
import { served } from './land.ts';

/** A run whose land step waits, started at the minute `at`. */
const waiting = (id: string, at: string) =>
  served(id, { repo: '/r', workspace: null, startedAt: `2026-01-01T00:${at}:00Z` }) as unknown as ServedRun;

/** Where a hook of `factory` works, that runs no command. */
const hookOf = (factory: string) =>
  ({ cwd: '/r', signal: new AbortController().signal, nemia: {} as Nemia, factory, stateDirectory: '/s', log: () => {} }) satisfies Here;

/** What a world's invariants found broken, by the thing it holds, so a planted bug is told by what broke. */
type Broken = ('slot' | 'base' | 'checkout')[];

/** Whether an actor failed, in words: a world where one does says nothing. */
const failedIn = (ended: (actor: never) => { ok: boolean }, actors: readonly string[]) =>
  actors.flatMap((actor) => (ended(actor as never).ok ? [] : [`${actor} failed: ${inspect(ended(actor as never))}`])).at(0) ?? null;

type Bug = 'none' | 'a slot given is not recorded' | 'no lock';

/** Two runs ask for the slot side by side, one that waits asking once more, and the one it is given to writes its turn. */
const slots = (bug: Bug, broken: Broken = []) =>
  exploreOrders(({ through }) => {
    const runs = [waiting('r-1', '01'), waiting('r-2', '02')] as const;
    const api = through('api', {
      runs: async () => structuredClone(runs),
      turn: async (run: ServedRun) => {
        const [check] = run.status.steps.at(-1)?.checks ?? [];
        if (check?.condition) Object.assign(check.condition, { status: 'True', reason: 'Slot' });
      },
    });
    const slot = slotAmong(api.runs, () => 0);
    const given: string[] = [];
    const ask = async (run: ServedRun) => {
      const behind = (await slot.take(run)) && (await slot.take(run));
      if (behind !== null) return behind;
      given.push(run.metadata.name);
      if (bug === 'a slot given is not recorded') slot.release(run.metadata.name);
      await api.turn(run);
      return null;
    };
    return {
      actors: { younger: () => ask(runs[1]), older: () => ask(runs[0]) },
      invariant: (ended) => {
        const failed = failedIn(ended, ['younger', 'older']);
        if (failed !== null || given.length === 1) return failed;
        broken.push('slot');
        return `the slot is held by ${given.join(' and ') || 'nobody'}`;
      },
    };
  });

/** Two runs merge into one base, each once it judged its change on the base as it stood. */
const merges = (bug: Bug, broken: Broken = []) =>
  exploreOrders(({ through }) => {
    let base = 0;
    const github = through('github', { base: async () => base, checks: async () => {}, merge: async () => void (base += 1) });
    const moved: string[] = [];
    const land = async (run: string) => {
      const work = async () => {
        const judged = await github.base();
        await github.checks();
        if (base !== judged) moved.push(run);
        await github.merge();
      };
      return await (bug === 'no lock' ? work() : within(hookOf('mill'), () => inTurn({ kind: 'base', of: 'main' }, work)));
    };
    return {
      actors: { first: () => land('r-1'), second: () => land('r-2') },
      invariant: (ended) => {
        const failed = failedIn(ended, ['first', 'second']);
        if (failed !== null || moved.length === 0) return failed;
        broken.push('base');
        return `${moved.join()} merged on a base moved since its check`;
      },
    };
  });

/** Two runs write one checkout, a merge begun and then ended. */
const checkouts = (bug: Bug, broken: Broken = []) =>
  exploreOrders(({ through }) => {
    const git = through('git', { merge: async () => {}, commit: async () => {} });
    let writing = 0;
    let most = 0;
    const land = async (order: string) => {
      const work = async () => {
        writing += 1;
        most = Math.max(most, writing);
        await git.merge();
        await git.commit();
        writing -= 1;
      };
      return await (bug === 'no lock' ? work() : within(hookOf('mill'), () => inTurn({ kind: 'checkout', of: '/r' }, work, order)));
    };
    return {
      actors: { second: () => land('2'), first: () => land('1') },
      invariant: (ended) => {
        const failed = failedIn(ended, ['second', 'first']);
        if (failed !== null || most === 1) return failed;
        broken.push('checkout');
        return `${most} gits were writing one checkout`;
      },
    };
  });

test('an older run that only looks takes no place in the line: a younger one that asks is given the slot', async () => {
  const [older, younger] = [waiting('r-1', '01'), waiting('r-2', '02')];
  const slot = slotAmong(
    async () => [older, younger],
    () => 0,
  );
  assert.equal(await slot.look(older), null);
  assert.equal(await slot.take(younger), null);
  assert.equal(await slot.look(older), 'r-2');
});

test('REFUSED: a slot not recorded as it is given, a base merged into with no lock and a checkout written with none', async () => {
  const broken: Broken = [];
  await assert.rejects(slots('a slot given is not recorded', broken));
  await assert.rejects(merges('no lock', broken));
  await assert.rejects(checkouts('no lock', broken));
  assert.deepEqual([...new Set(broken)], ['slot', 'base', 'checkout']);
});

test('in every order tried one run holds the slot, no run merges on a base moved since its check, and one git writes a checkout', async () => {
  await slots('none');
  await merges('none');
  await checkouts('none');
});

test('each factory of one process has a slot and locks of its own: what one holds, another takes', async () => {
  const of = (factory: string, run: ServedRun) => ({
    factory,
    nemia: { request: () => Promise.resolve({ items: [run], metadata: {} }) } as unknown as Nemia,
  });
  const [older, younger] = [waiting('r-1', '01'), waiting('r-2', '02')];
  const [mill, loom] = [of('mill', older), of('loom', younger)];
  assert.equal(await slotFor(mill).take(older), null);
  assert.equal(await slotFor(loom).take(younger), null);
  assert.equal(slotFor(mill), slotFor(mill), 'the runs of one factory ask for one slot');

  const order: string[] = [];
  let ends = () => {};
  const held = within(hookOf('mill'), () => inTurn({ kind: 'base', of: 'main' }, () => new Promise<void>((resolve) => (ends = resolve))));
  const next = within(hookOf('mill'), () => inTurn({ kind: 'base', of: 'main' }, async () => void order.push('mill')));
  await within(hookOf('loom'), () => inTurn({ kind: 'base', of: 'main' }, async () => void order.push('loom')));
  ends();
  await Promise.all([held, next]);
  assert.deepEqual(order, ['loom', 'mill']);
});
