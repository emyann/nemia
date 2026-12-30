/**
 * The fields of a run's closeout in groups by who asked for them, read off who declares each as the api serves it; proved by
 * `contracts/field-groups.contract.ts`. Pure.
 */
import type { OutputDeclarer } from 'objects';
import type { FieldGroupsOf } from '../../contracts/field-groups.contract.ts';

/** The group of the fields the step's agent, or the step, asked for; none where it asked for nothing. */
const groupOf = (owners: Readonly<Record<string, OutputDeclarer>>, by: OutputDeclarer['by']) => {
  const asked = Object.entries(owners).filter(([, owner]) => owner.by === by);
  const first = asked.at(0);
  return first === undefined ? [] : [{ by: first[1], fields: asked.map(([field]) => field) }];
};

/**
 * The groups: the fields the step's agent asked for, then those the step asked for, each in the order served.
 * @param owners Who declares each field of the closeout.
 */
export const fieldGroupsOf: FieldGroupsOf = (owners) => [...groupOf(owners, 'agent'), ...groupOf(owners, 'step')];
