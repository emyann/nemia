/**
 * `handoffsOf` on the graphs the board draws (`src/lib/handoffs.ts`): the four laws the verifier leaves bounded
 * (`handoffsTestedSpec`, `contracts/hand-offs.contract.ts`) held for each picked node under several marks, each seen refusing the
 * break it names. The three it proves are not tested here.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { handoffsTestedSpec, type HandoffArc, type HandoffEdge, type NodeMark } from '../contracts/hand-offs.contract.ts';
import { handoffsOf } from '../src/lib/handoffs.ts';

type Run = { input: [string, readonly HandoffEdge[], readonly NodeMark[]]; output: HandoffArc[] };

const laws = Object.entries(handoffsTestedSpec.ensures).map(([name, law]) => [name, holds(law as never) as (run: Run) => boolean] as const);

const NAMES = ['design', 'next', 'implement', 'review', 'land', 'start-parts'];

const edgesOf = (goneRound: boolean, declaredToo: boolean) => {
  const edges: HandoffEdge[] = [
    { from: 'design', to: 'implement', thing: 'spec', kind: 'consumes', goneRound: false },
    { from: 'design', to: 'review', thing: 'spec', kind: 'consumes', goneRound: false },
    { from: 'design', to: 'start-parts', thing: 'spec', kind: 'consumes', goneRound: false },
    { from: 'review', to: 'implement', thing: 'findings', kind: 'loop', goneRound },
    { from: 'review', to: 'implement', thing: 'findings', kind: 'loop', goneRound },
    ...(declaredToo ? [{ from: 'review', to: 'implement', thing: 'findings', kind: 'consumes' as const, goneRound: false }] : []),
  ];
  return edges;
};

const MARKS = ['done', 'alive', 'half', 'yours', 'failure', 'rest', 'waits', 'todo', 'off'] as const;
const marksOf = (all: (typeof MARKS)[number], some: (typeof MARKS)[number]) => {
  const marks: NodeMark[] = NAMES.map((name, i) => ({ name, mark: i % 2 === 0 ? all : some }));
  return marks;
};

describe('the tested laws of handoffsOf', () => {
  test('hold for each picked node of the graphs the board draws, under each pair of marks', () => {
    for (const goneRound of [false, true])
      for (const declaredToo of [false, true])
        for (const all of MARKS)
          for (const some of MARKS)
            for (const picked of [...NAMES, 'nobody']) {
              const edges = edgesOf(goneRound, declaredToo);
              const marks = marksOf(all, some);
              const output = handoffsOf(picked, edges, marks);
              assert.deepEqual(
                laws.filter(([, law]) => !law({ input: [picked, edges, marks], output })).map(([name]) => name),
                [],
                `${picked} ${all} ${some}`,
              );
            }
  });

  test('each law refuses the break it names', () => {
    const done = marksOf('done', 'done');
    const edges = edgesOf(true, false);
    const right = handoffsOf('design', edges, done);
    const loopRight = handoffsOf('implement', edges, done);
    const rows: Array<[string, string, HandoffArc[]]> = [
      ['everyHandoffOfThePicked', 'design', []],
      ['eachOnce', 'design', [...right, ...right]],
      ['solidWhereDeclaredAndHanded', 'design', right.map((arc) => ({ ...arc, line: 'ahead' as const }))],
      [
        'dashedWhereTheLoopHanded',
        'implement',
        loopRight.map((arc) => ({ ...arc, line: arc.thing === 'findings' ? ('declared' as const) : arc.line })),
      ],
    ];
    assert.deepEqual(rows.map(([name]) => name).sort(), laws.map(([name]) => name).sort(), 'a break for every law');
    for (const [name, picked, output] of rows) {
      const refused = laws.filter(([, law]) => !law({ input: [picked, edges, done], output })).map(([law]) => law);
      assert.ok(refused.includes(name), `${name} refuses its break: ${refused.join()}`);
    }
  });
});
