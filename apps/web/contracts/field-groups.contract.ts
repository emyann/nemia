/**
 * The fields of a run's closeout in groups by who asked for them (`fieldGroupsOf`, src/lib/fieldGroups.ts): those the step's agent
 * declares, then those the step declares, read off who declares each as the closeout serves it (`owners`). What a field holds, and the
 * chip that draws it, are the caller's.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { OutputDeclarer } from 'objects';

/** The fields one declarer asked for: who it is, by name and schema file, and its fields in the closeout's order. */
export type FieldGroup = { readonly by: OutputDeclarer; readonly fields: readonly string[] };

/** Whether two declarers are the same one. */
const same = (a: OutputDeclarer, b: OutputDeclarer) => a.by === b.by && a.name === b.name && a.file === b.file;

/** The fields the step's agent, or the step, asked for, in the order they are served. */
const askedBy = (owners: Readonly<Record<string, OutputDeclarer>>, by: OutputDeclarer['by']) =>
  Object.entries(owners)
    .filter(([, owner]) => owner.by === by)
    .map(([field]) => field);

/** Whether two lists hold the same names in the same order. */
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((name, i) => name === b.at(i));

const fieldGroupsOfSpec = spec<(owners: Readonly<Record<string, OutputDeclarer>>) => readonly FieldGroup[]>({
  /** What the api serves: a step has one agent at most, so two fields declared by the same kind have the same declarer. */
  requires: ({ input: [owners] }) => Object.values(owners).every((a) => Object.values(owners).every((b) => a.by !== b.by || same(a, b))),
  ensures: {
    eachFieldUnderItsDeclarer: {
      description: 'Each field is in the group of the declarer the api serves for it',
      condition: ({ input: [owners], output: groups }) =>
        Object.entries(owners).every(([field, by]) => groups.some((group) => same(group.by, by) && group.fields.includes(field))),
    },
    noFieldOfAnother: {
      description: 'A group holds no field another declarer asked for',
      condition: ({ input: [owners], output: groups }) =>
        groups.every((group) =>
          group.fields.every((field) => Object.entries(owners).some(([name, by]) => name === field && same(by, group.by))),
        ),
    },
    inTheOrderServed: {
      description: "The agent's fields, and the step's, are each in the order they are served, once each",
      condition: ({ input: [owners], output: groups }) =>
        groups.every((group) => sameList(group.fields, group.by.by === 'agent' ? askedBy(owners, 'agent') : askedBy(owners, 'step'))),
    },
    noEmptyGroup: {
      description: 'A declarer that asked for nothing has no group',
      condition: ({ output: groups }) => groups.every((group) => group.fields.length > 0),
    },
    theAgentFirst: {
      description: "There is one group a declarer at most, the agent's before the step's",
      condition: ({ output: groups }) =>
        groups.length <= 2 && (groups.length < 2 || (groups.at(0)?.by.by === 'agent' && groups.at(1)?.by.by === 'step')),
    },
  },
});

/** `fieldGroupsOf`'s type, which src/lib/fieldGroups.ts takes. */
export type FieldGroupsOf = Implementation<typeof fieldGroupsOfSpec>;
