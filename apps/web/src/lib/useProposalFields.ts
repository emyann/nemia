/**
 * What a proposal changes, read once for every part that draws it (the diffs, the folds, the contents and the chips): for each of its
 * changes, its object, the definition it is set against, its fields (`fieldChanges`) and their counts (`fieldLines`). The definition is
 * the one the proposal kept as it stood (`status.before`) once it applied, none for an object it makes, and else the one as it stands
 * now, read live (`definitionNowQuery`), shared by key.
 */
import { useQueries } from '@tanstack/react-query';
import {
  RESOURCE_PLURALS,
  fieldChanges,
  fieldLines,
  proposedOf,
  type FieldChange,
  type ObjectLines,
  type Proposal,
  type ProposalChange,
  type ProposedObject,
} from 'objects';
import { definitionNowQuery } from '@/lib/api/proposals';
import { isObject } from '@/lib/api/viewJson';

/** Whether a change's definition is read, still being read, or could not be read. */
type FieldsRead = 'ready' | 'reading' | 'trouble';

/** One change of a proposal, with what it does to each field of its object. */
export type ProposalFields = {
  readonly change: ProposalChange;
  readonly object: ProposedObject | undefined;
  readonly read: FieldsRead;
  readonly error: unknown;
  /** Whether what it is set against is the definition as it stands now, rather than as the proposal kept it. */
  readonly live: boolean;
  /** Its object's spec as it stood, and as it will read: each undefined where there is none, or while it is read. */
  readonly before: unknown;
  readonly after: unknown;
  readonly fields: readonly FieldChange[];
  readonly lines: ObjectLines;
};

/** The proposal's object that `change` names, if it carries one. */
const objectOf = (proposal: Proposal, change: ProposalChange) =>
  proposal.spec.objects.find((o) => RESOURCE_PLURALS[o.kind] === change.resource && o.metadata.name === change.name);

/** Whether `object` removes files of its factory's home, whose text its diff then reads. */
const removesHomeFiles = (object: ProposedObject | undefined) => isObject(object?.spec) && isObject(object.spec.homeFiles);

/**
 * Each change of `proposal`, in the factory `factory`, with its fields and their counts.
 * @param factory The factory's name.
 * @param proposal The proposal.
 */
export function useProposalFields(factory: string, proposal: Proposal) {
  const kept = proposal.status.before;
  const items = proposal.status.changes.map((change) => ({ change, object: objectOf(proposal, change) }));
  const reads = useQueries({
    queries: items.map(({ change, object }) => {
      const options = definitionNowQuery(factory, object?.kind ?? 'Workflow', change.name, removesHomeFiles(object));
      const needed = object !== undefined && kept === undefined && change.verb !== 'create';
      return needed ? options : { ...options, enabled: false };
    }),
  });
  return items.map(({ change, object }, at) => {
    const read = reads[at];
    if (object === undefined)
      return {
        change,
        object,
        read: 'ready',
        error: undefined,
        live: false,
        before: undefined,
        after: undefined,
        fields: [],
        lines: { added: 0, removed: 0 },
      } satisfies ProposalFields;
    let before: unknown;
    let state: FieldsRead = 'ready';
    if (kept !== undefined) before = kept.find((b) => b.kind === object.kind && b.metadata.name === change.name)?.spec;
    else if (change.verb !== 'create') {
      if (read?.data !== undefined) before = read.data ?? undefined;
      else state = read?.error ? 'trouble' : 'reading';
    }
    const after = change.verb === 'delete' ? undefined : proposedOf(object.kind, before, object.spec);
    const fields = state === 'ready' ? fieldChanges(object.kind, change.name, before, after) : [];
    const lines = fields.reduce<ObjectLines>(
      (sum, field) => {
        const counted = fieldLines(field);
        return { added: sum.added + counted.added, removed: sum.removed + counted.removed };
      },
      { added: 0, removed: 0 },
    );
    return {
      change,
      object,
      read: state,
      error: read?.error ?? undefined,
      live: kept === undefined && change.verb !== 'create',
      before,
      after,
      fields,
      lines,
    } satisfies ProposalFields;
  });
}
