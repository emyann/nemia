/**
 * The parts a step signs off with (agent-orchestrator, src/parts/parts.ts, `partsRefusal`): a field of its declared output marked
 * `"x-shape": "parts"`, which a workflow node's `forEach: <step>.<field>` starts one run for each of, in the list's order, a part's run
 * started `--after` the runs of the parts it needs.
 *
 * `partsRefusal` says why a list of parts cannot be started, and the run refuses that closeout back to its agent as it refuses budgets a
 * gate cannot set (`budgetRefusals`); the node reads the same refusal again before it starts anything. A part names only parts listed
 * before it in `after`, so the list's own order is an order the parts can be started in, and no list it takes holds a cycle: the plan
 * folder's `after:` between cards is the shape it takes, said in the order the parts are listed.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A part as the refusal reads it: its name, unique in the list, and the names of the parts it needs, each listed before it. */
export type PartNeeds = { readonly name: string; readonly after: readonly string[] };

/** Whether no two parts share a name. */
const onceEach = (parts: readonly PartNeeds[]) => parts.every((p, i) => parts.every((q, j) => i === j || q.name !== p.name));

/** Whether each part needs only parts listed before it: none it does not list, never itself, never one after it. */
const needsOnlyEarlier = (parts: readonly PartNeeds[]) =>
  parts.every((p, i) => p.after.every((need) => parts.slice(0, i).some((q) => q.name === need)));

const partsRefusalSpec = spec<(parts: readonly PartNeeds[]) => string | null>({
  ensures: {
    onceAName: {
      description: 'Two parts of one name are refused: a part is found again by its name',
      condition: ({ input: [parts], output }) => onceEach(parts) || output !== null,
    },
    needsAnEarlierPart: {
      description: 'A part that needs one not listed before it, itself or one after it included, is refused',
      condition: ({ input: [parts], output }) => needsOnlyEarlier(parts) || output !== null,
    },
    takenOtherwise: {
      description: 'Parts each named once, each needing only parts listed before it, are taken: no list among them is refused',
      condition: ({ input: [parts], output }) => !(onceEach(parts) && needsOnlyEarlier(parts)) || output === null,
    },
  },
});

/** `partsRefusal`'s type, which src/parts/parts.ts takes: why a list of parts cannot be started, or null. */
export type PartsRefusal = Implementation<typeof partsRefusalSpec>;
