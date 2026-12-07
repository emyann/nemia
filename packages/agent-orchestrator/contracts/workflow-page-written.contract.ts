/**
 * What a write of a workflow writes into its page, the folder's `WORKFLOW.md` (agent-orchestrator, src/folder/folder.ts), whichever
 * writer writes it: the library's write (`PUT /api/workflows/<name>`), a proposal's apply, a factory upgrade's proposal, and the preview
 * of the spec a proposal will hold once written (`mergedSpec`).
 *
 * A Workflow's spec says the three parts of its page: its `description` (the frontmatter's `description:` line), its `needs` (the
 * frontmatter's `needs:` list) and its `body` (the markdown below the frontmatter). A part the write gives is written as given, `null` and
 * an empty list included, which take the part away; a part it leaves out keeps the page's own. The write writes nothing where every part
 * it gives says what the page on disk says already, so a Workflow read and proposed back leaves its page byte for byte.
 *
 * The caller reads the parts on disk with the parser's one pattern (`FRONTMATTER`, src/step/step.ts), keeps the frontmatter's other keys,
 * and says whether the needs given are the disk's (`needsSame`): a list of maps compared whole, which the laws take as given. Whether
 * what is written may be written (a description, on one line) is `workflowPageRefusal`'s, asked after.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Need } from 'objects';

/** A workflow's page as its spec says it: its description line, its machine needs and its body, each none where it says none. */
export type WorkflowPage = {
  readonly description: string | null;
  readonly needs: readonly Need[];
  readonly body: string | null;
};

/** The parts a write gives, each left out (undefined) to keep the page's own. */
export type WorkflowPageGiven = {
  readonly description?: string | null;
  readonly needs?: readonly Need[];
  readonly body?: string | null;
};

const descriptionKept = (disk: WorkflowPage, given: WorkflowPageGiven) =>
  given.description === undefined || given.description === disk.description;
const bodyKept = (disk: WorkflowPage, given: WorkflowPageGiven) => given.body === undefined || given.body === disk.body;
const needsKept = (given: WorkflowPageGiven, needsSame: boolean) => given.needs === undefined || needsSame;
/**
 * As many needs, the part of "the same needs" tsverify proves: it models no identity between two lists or two records, so that each
 * need written is the one asked, in its order, is held by a test (test/workflow.test.ts).
 */
const asManyNeeds = (written: readonly Need[], asked: readonly Need[]) => written.length === asked.length;

const workflowPageWrittenSpec = spec<(disk: WorkflowPage, given: WorkflowPageGiven, needsSame: boolean) => WorkflowPage | undefined>({
  ensures: {
    writesExactlyWhenAPartChanges: {
      description:
        'A write writes the page exactly when a part it gives differs from the one on disk: given none, or only what the disk says, it writes nothing',
      condition: ({ input: [disk, given, needsSame], output }) =>
        (output === undefined) === (descriptionKept(disk, given) && bodyKept(disk, given) && needsKept(given, needsSame)),
    },
    givenDescriptionWritten: {
      description: 'A description the write gives is the one written, null taking it away',
      condition: ({ input: [, given], output }) =>
        output === undefined || given.description === undefined || output.description === given.description,
    },
    leftOutDescriptionKept: {
      description: "A description the write leaves out is the page's own",
      condition: ({ input: [disk, given], output }) =>
        output === undefined || given.description !== undefined || output.description === disk.description,
    },
    givenNeedsWritten: {
      description: 'Needs the write gives are as many as written, an empty list taking them away',
      condition: ({ input: [, given], output }) =>
        output === undefined || given.needs === undefined || asManyNeeds(output.needs, given.needs),
    },
    leftOutNeedsKept: {
      description: "Needs the write leaves out are as many as the page's own",
      condition: ({ input: [disk, given], output }) =>
        output === undefined || given.needs !== undefined || asManyNeeds(output.needs, disk.needs),
    },
    givenBodyWritten: {
      description: 'A body the write gives is the one written, null leaving the page its frontmatter alone',
      condition: ({ input: [, given], output }) => output === undefined || given.body === undefined || output.body === given.body,
    },
    leftOutBodyKept: {
      description: "A body the write leaves out is the page's own",
      condition: ({ input: [disk, given], output }) => output === undefined || given.body !== undefined || output.body === disk.body,
    },
  },
});

/**
 * `workflowPageWritten`'s type, which `src/folder/folder.ts` takes: the page's parts a write writes over the disk's, or undefined where it
 * writes nothing.
 */
export type WorkflowPageWrittenOf = Implementation<typeof workflowPageWrittenSpec>;
