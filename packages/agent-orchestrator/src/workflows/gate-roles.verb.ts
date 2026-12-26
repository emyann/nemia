/**
 * The roles the gates of a factory's workflow name, each checked where the workflow is written: a role some role of the factory answers
 * for. A name nobody's role names would leave the owner alone to answer, found out at the first run that waits.
 */
import { Effect } from 'effect';
import type { RoleSpec } from 'objects';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { splitFrontmatter } from '../step/step.ts';
import { Invalid } from '../refusal/refusal.ts';
import { gateReachOf } from '../role/index.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { RoleDoor } from '../role/role.store.ts';
import { accessIn } from '../role/tree-access.store.ts';
import { tried } from '../runtime-client.ts';
import { gateDrafted } from '../workflow/index.ts';

/** A step as a write of a workflow gives it: its keys flat, or as a Workflow's `keys`, or the whole text of its file. */
type WrittenStep = {
  readonly name: string;
  readonly gate?: unknown;
  readonly keys?: { readonly gate?: unknown };
  readonly file?: string;
};

/** The `gate:` of a step as written. */
const gateOf = ({ name, gate, keys, file }: WrittenStep) => {
  const block = file === undefined ? null : splitFrontmatter(name, file).block;
  return block === null ? (gate ?? keys?.gate) : (frontmatterValues(block) as { readonly gate?: unknown } | null)?.gate;
};

/** The Roles the tree of `factory` carries, none for a factory that has no tree. */
const treeRoles = Effect.fnUntraced(function* (factory: string) {
  const tree = (yield* factoryOrNone(factory))?.tree;
  const access = tree === undefined ? undefined : yield* tried(() => accessIn(tree));
  return (access?.documents ?? []).flatMap(({ kind, spec }) => (kind === 'Role' ? [spec as RoleSpec] : []));
});

/**
 * Refuse (`Invalid`) the write of the workflow `workflow` into `factory` where a step's gate names a role that no Role of the factory (its
 * store's, or its tree's, which the next pass writes), no ClusterRole and none of `beside` names in a rule that answers gates. A rule that
 * names no role answers every gate and names none.
 * @param factory The factory the workflow is written into.
 * @param workflow The workflow's name.
 * @param steps The workflow's steps as the write gives them.
 * @param beside The Roles the same proposal writes.
 * @param composed The Roles of the tree an upgrade composes, read in place of the factory's tree where the write resolves its conflicts:
 *   an add-on's node and the role its gate names come in one upgrade.
 */
export const gateRolesJudged = Effect.fnUntraced(function* (
  factory: string,
  workflow: string,
  steps: readonly WrittenStep[],
  beside: readonly RoleSpec[] = [],
  composed?: readonly RoleSpec[],
) {
  const named = yield* tried(() =>
    steps.flatMap((step) => {
      const read = gateDrafted(step.name, gateOf(step));
      return typeof read === 'object' && read.role !== undefined && !read.role.includes('${{')
        ? [{ step: step.name, role: read.role }]
        : [];
    }),
  );
  if (named.length === 0) return;
  const door = yield* RoleDoor;
  const carried = composed ?? (yield* treeRoles(factory));
  const written = [...(yield* door.roles.list(factory)), ...(yield* door.clusterRoles.list(null))].map(({ spec }) => spec);
  const known = new Set([...written, ...carried, ...beside].flatMap(({ rules }) => gateReachOf(rules).roles));
  const lost = named.find(({ role }) => !known.has(role));
  if (lost === undefined) return;
  return yield* Effect.fail(
    new Invalid({
      details: { kind: 'Workflow', name: workflow, causes: [{ reason: 'FieldValueNotFound', field: `steps[${lost.step}].gate` }] },
      message: `the gate of ${lost.step} names the role ${lost.role}, and no role of ${factory} answers for it: write a Role first whose rules grant create on gates/answer with ${lost.role} among its resourceNames, or name a role there is. Nothing was written.`,
    }),
  );
});
