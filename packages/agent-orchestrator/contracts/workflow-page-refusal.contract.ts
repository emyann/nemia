/**
 * Why a workflow's folder cannot start a run or be written for want of its page (agent-orchestrator, src/folder/folder.ts): the
 * folder's `WORKFLOW.md`, whose frontmatter says in one line what the workflow is for (`description:`). Asked by a start (`stepsIn`,
 * src/start/start.verb.ts), by the listing a read serves (its `error`), and by every write of a workflow (the door's, a proposal's
 * check), on the page the write would leave. Never asked by a tick of a run in flight, whose frozen folder is read for its steps alone.
 *
 * The caller reads the folder: whether a `WORKFLOW.md` is there (`found`) and its description as the frontmatter writes it, null where
 * it writes none or a blank one. The message a refusal is thrown with, naming the folder and the fix, is the caller's, by `reason`.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A folder's page as the refusal reads it: whether it has one, and its description, null where blank or left out. */
export type WorkflowPageRead = { readonly found: boolean; readonly description: string | null };

/** Why a page is refused: none in the folder, none saying what the workflow is for, or a description over more than one line. */
export type WorkflowPageRefusalReason = 'no-page' | 'no-description' | 'description-lines';

/** A refusal of a page, by its reason. */
export type WorkflowPageRefused = { readonly reason: WorkflowPageRefusalReason };

const pageHolds = (page: WorkflowPageRead) => page.found && page.description !== null && !page.description.includes('\n');

const workflowPageRefusalSpec = spec<(page: WorkflowPageRead) => WorkflowPageRefused | undefined>({
  ensures: {
    refusedExactlyWhenThePageFails: {
      description: 'A folder is refused exactly when it has no page, or its page says in no single line what the workflow is for',
      condition: ({ input: [page], output }) => (output === undefined) === pageHolds(page),
    },
    noPageSaidFirst: {
      description: 'A folder with no WORKFLOW.md is refused for that, whatever else it holds',
      condition: ({ input: [page], output }) => page.found || output?.reason === 'no-page',
    },
    noDescriptionSaid: {
      description: 'A page that writes no description is refused for that',
      condition: ({ input: [page], output }) => !page.found || page.description !== null || output?.reason === 'no-description',
    },
    descriptionOverLinesSaid: {
      description: 'A page whose description runs over more than one line is refused for that',
      condition: ({ input: [page], output }) =>
        !page.found || page.description === null || !page.description.includes('\n') || output?.reason === 'description-lines',
    },
  },
});

/** `workflowPageRefusal`'s type, which `src/folder/folder.ts` takes: why the page is refused, or undefined where it holds. */
export type WorkflowPageRefusalOf = Implementation<typeof workflowPageRefusalSpec>;
