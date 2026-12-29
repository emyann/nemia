/**
 * The MCP servers the steps of a proposal name, judged as it is filed over all its objects together, as its apply judges them one by one
 * (`apply/write.verb.ts`): nobody is asked to approve what the apply would refuse.
 */
import path from 'node:path';
import { Effect } from 'effect';
import type { ProposedObject, WorkflowWriteSpec } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { factoryWriteOf } from '../workflows/workflows.verb.ts';
import { namedServersJudged, objectServersJudged } from '../workflows/named-servers.verb.ts';
import { treeDir, type ProposalPlace } from './current.verb.ts';
import { nodeDraftOf } from './workflow-spec.ts';

/**
 * Refuse the proposal of `objects` in `factory` where, once all are written, a step of it names a server the factory does not hold.
 * @param place Where the definitions are read.
 * @param factory The factory the proposal is in.
 * @param objects The proposal's objects, each with its whole spec.
 */
export const proposedServersJudged = Effect.fn('proposedServersJudged')(function* (
  place: ProposalPlace,
  factory: string,
  objects: readonly ProposedObject[],
) {
  for (const object of objects) {
    if (object.kind !== 'Workflow' || object.verb === 'delete') {
      yield* Effect.provideService(objectServersJudged(factory, object, objects), StoreRoot, place.home);
      continue;
    }
    const { name } = object.metadata;
    const steps = (object.spec as WorkflowWriteSpec).nodes.map(nodeDraftOf);
    const read = yield* factoryWriteOf(place.home, factory, name);
    const dir = path.join(yield* treeDir(place.home, factory, 'workflows'), name);
    yield* Effect.provideService(namedServersJudged(factory, { name, dir, steps, ...read }, objects), StoreRoot, place.home);
  }
});
