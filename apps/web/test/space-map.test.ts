/**
 * The laws of the whole map of space (`spaceMapTestedSpec`, contracts/space-map.contract.ts), which the verifier leaves bounded, held on
 * the real layout over seeded lists, each seen to refuse a map that breaks it; and the shape of its blocks, which no law says.
 */
import { holds } from '@emyann/tsverify';
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { type SpaceBox, spaceMapTestedSpec } from '../contracts/space-map.contract.ts';
import { spaceMap } from '../src/lib/spaceMap.ts';

/** Numbers from 0 up to 1, the same on every run. */
const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};

/** Lists of weights, the largest first: none, one, one that dwarfs the rest, then drawn ones of up to 25. */
const lists = () => {
  const next = seeded(7);
  const drawn = Array.from({ length: 300 }, () =>
    Array.from({ length: 1 + Math.floor(next() * 25) }, () => 1 + Math.floor(next() ** 4 * 50_000_000)).sort((a, b) => b - a),
  );
  return [[], [1], [90_000_000, 3, 2, 1, 1], Array.from({ length: 25 }, () => 7), ...drawn];
};

const RATIOS = [50, 100, 140, 400];

/** The names of the laws `boxes` breaks as the map of `weights`. */
const broken = (weights: readonly number[], boxes: readonly SpaceBox[]) =>
  Object.entries(spaceMapTestedSpec.ensures)
    .filter(([, law]) => !holds(law)({ input: [weights, 140], output: boxes } as never))
    .map(([name]) => name);

test('spaceMap keeps the five laws of the whole map, over lists of none to 25 blocks at four shapes', () => {
  for (const weights of lists())
    for (const ratio of RATIOS) assert.deepEqual(broken(weights, spaceMap(weights, ratio)), [], `${weights.join()} at ${ratio}`);
});

test('REFUSED: each law refuses a map that breaks it', () => {
  const half: SpaceBox = { left: 0, top: 0, right: 5_000, bottom: 10_000 };
  const other: SpaceBox = { ...half, left: 5_000, right: 10_000 };
  const rows: [string, readonly SpaceBox[]][] = [
    ['aBlockEach', [half]],
    ['insideTheMap', [half, { ...other, right: 10_001 }]],
    ['noneOverAnother', [half, { ...other, left: 4_000 }]],
    ['noRoomLeft', [half, { ...other, left: 5_100 }]],
    [
      'asLargeAsItHolds',
      [
        { ...half, right: 6_000 },
        { ...other, left: 6_000 },
      ],
    ],
  ];
  assert.deepEqual(broken([1, 1], [half, other]), []);
  for (const [law, boxes] of rows) assert.ok(broken([1, 1], boxes).includes(law), law);
});

test('no block of a store like the drawn one is more than three times longer than wide', () => {
  const sizes = [270, 180, 87, 64, 48, 38, 18, 17, 17, 15, 15];
  for (const { left, top, right, bottom } of spaceMap(sizes, 140)) {
    const proportion = ((right - left) * 1.4) / (bottom - top);
    assert.ok(Math.max(proportion, 1 / proportion) <= 3, String(proportion));
  }
});
