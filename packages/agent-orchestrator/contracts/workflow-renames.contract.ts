/**
 * Why the names an upgrade gives the workflow blocks it attaches cannot be taken (agent-orchestrator, src/factory/applied/renames.ts,
 * `renamesRefusal`): `--rename <block>=<name>`, the api's `renames`, lets a person add a block `workflow/<name>@<catalog>` under another
 * name in their factory. The block keeps its identity: its add-on's name (`workflow-<name>`), its source and its pin are what point at it,
 * and the name it takes is only the folder its workflow lands in (`FactoryAddOn.as`), so renaming it moves nothing that finds it.
 *
 * A rename names a block this same filing attaches, as the filing gives it; only a workflow is renamed, since an agent or a skill is
 * found by its name from the steps that hire or load it; a block is renamed once; and two blocks are not given one name. A name that is
 * no folder's name, and one the factory's tree already holds, are refused where every name is (`BLOCK_NAME`, and the assembly's refusal
 * of a folder that is there already), not here.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One package the filing attaches: the source as it gives it, and the kind of block it is, null for an add-on. */
export type Attached = { readonly given: string; readonly block: 'workflow' | 'agent' | 'skill' | null };

/** One rename asked: the block as the filing gives it, and the name its workflow takes in the factory. */
export type Rename = { readonly block: string; readonly name: string };

/** Why a rename is refused: no block attached by that source, not a workflow, a block renamed twice, two blocks given one name. */
export type RenameRefused = {
  readonly reason: 'NotAttached' | 'NotAWorkflow' | 'RenamedTwice' | 'NameTaken';
  readonly block: string;
};

/** The attach `given` names, if any. */
const attachedAs = (attached: readonly Attached[], given: string) => attached.find((a) => a.given === given);

/** Whether `r` names a workflow block the filing attaches. */
const fine = (attached: readonly Attached[], r: Rename) => attachedAs(attached, r.block)?.block === 'workflow';

const renamesSpec = spec<(attached: readonly Attached[], renames: readonly Rename[]) => RenameRefused | null>({
  open: ['output.reason'],
  ensures: {
    notAttachedRefused: {
      description: 'A rename of a block this filing does not attach is refused, naming it',
      condition: ({ input: [attached, renames], output }) =>
        renames.every((r) => attachedAs(attached, r.block) !== undefined) || output !== null,
    },
    onlyWorkflowsRenamed: {
      description: 'A rename of an add-on, an agent or a skill is refused: only a workflow block takes another name',
      condition: ({ input: [attached, renames], output }) =>
        renames.every((r) => attachedAs(attached, r.block) === undefined || fine(attached, r)) || output !== null,
    },
    renamedOnce: {
      description: 'A block renamed twice in one filing is refused',
      condition: ({ input: [, renames], output }) =>
        renames.every((r, i) => !renames.slice(0, i).some((s) => s.block === r.block)) || output !== null,
    },
    oneNameOneBlock: {
      description: 'Two blocks given one name are refused',
      condition: ({ input: [, renames], output }) =>
        renames.every((r, i) => !renames.slice(0, i).some((s) => s.block !== r.block && s.name === r.name)) || output !== null,
    },
    otherwiseTaken: {
      description: 'Renames of distinct workflow blocks this filing attaches, each once and each to its own name, are taken',
      condition: ({ input: [attached, renames], output }) =>
        !renames.every(
          (r, i) => fine(attached, r) && !renames.slice(0, i).some((s) => s.block === r.block || s.name === r.name),
        ) || output === null,
    },
    refusalNamesARename: {
      description: 'A refusal names a block one of the renames gives',
      condition: ({ input: [, renames], output }) => output === null || renames.some((r) => r.block === output.block),
    },
  },
});

/** `renamesRefusal`'s type, which the code takes: it then imports nothing of tsverify. */
export type RenamesRefusal = Implementation<typeof renamesSpec>;
