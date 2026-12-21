/**
 * The renames an upgrade asks of the workflow blocks it attaches, judged before anything is read (`renamesRefusal`). The name a block
 * takes is only the folder its workflow lands in; the block's add-on, source and pin are unchanged.
 */
import type { RenamesRefusal } from '../../../contracts/workflow-renames.contract.ts';

/**
 * The first rename an upgrade is refused for: a block this filing does not attach, one that is no workflow, one renamed twice, or two
 * given one name; null where each is taken.
 * @param attached What the filing attaches, each as it is given and the kind of block it is, null for an add-on.
 * @param renames Each rename asked: the block as given and the name its workflow takes.
 */
export const renamesRefusal: RenamesRefusal = (attached, renames) => {
  const absent = renames.find((r) => !attached.some((a) => a.given === r.block));
  if (absent !== undefined) return { reason: 'NotAttached', block: absent.block };
  const notWorkflow = renames.find((r) => attached.find((a) => a.given === r.block)?.block !== 'workflow');
  if (notWorkflow !== undefined) return { reason: 'NotAWorkflow', block: notWorkflow.block };
  const twice = renames.find((r, i) => renames.slice(0, i).some((s) => s.block === r.block));
  if (twice !== undefined) return { reason: 'RenamedTwice', block: twice.block };
  const same = renames.find((r, i) => renames.slice(0, i).some((s) => s.name === r.name));
  if (same !== undefined) return { reason: 'NameTaken', block: same.block };
  return null;
};
