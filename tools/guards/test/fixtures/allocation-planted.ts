/**
 * A pass that allocates and collects, for the warm measure's sampling profiler: `node allocation-planted.ts` allocates some 200 MB of
 * short-lived objects in `plantedAllocations`, keeping only the last array, and prints `{ bytes, sites }` as `allocationOf` and
 * `sitesOf` report them. It runs without `--expose-gc`: the objects are collected as the heap fills, and counted all the same.
 */
import path from 'node:path';
import { allocationOf, sitesOf } from '../../../store-measure/allocation.ts';

let kept: { i: number; s: string }[] = [];

const plantedAllocations = async () => {
  for (let round = 0; round < 40; round++) {
    const made: { i: number; s: string }[] = [];
    for (let i = 0; i < 100_000; i++) made.push({ i, s: 'x' + i });
    kept = made;
  }
};

const { bytes, profile } = await allocationOf(plantedAllocations);
const { sites } = sitesOf([profile], path.resolve(import.meta.dirname, '..', '..', '..', '..'));
process.stdout.write(JSON.stringify({ bytes, kept: kept.length, sites }));
