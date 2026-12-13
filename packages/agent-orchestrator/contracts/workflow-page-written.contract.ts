/**
 * What a write of a workflow writes into its page, the folder's `WORKFLOW.md` (agent-orchestrator, src/folder/folder.ts), whichever
 * writer writes it: the library's write (`PUT /api/workflows/<name>`), a proposal's apply, a factory upgrade's proposal, and the preview
 * of the spec a proposal will hold once written (`mergedSpec`).
 *
 * A Workflow's spec says the six parts of its page: its `description` (the frontmatter's `description:` line), its `needs` (the
 * frontmatter's `needs:` list), what a run of it `takes` (the frontmatter's `takes:`, each thing by name, with what it is and whether a
 * run may start without it), what it `handsBack` (the frontmatter's `handsBack:` list), the `settings` it declares (the frontmatter's
 * `settings:`, each by name, with its type, what it is for, its default and its group) and its `body` (the markdown below the
 * frontmatter). A part the write gives is written as given, `null` and an empty list included, which take the part away; a part it leaves
 * out keeps the page's own. The write writes nothing where every part it gives says what the page on disk says already, so a Workflow read
 * and proposed back leaves its page byte for byte. A factory upgrade's resolution gives the settings its merged page declares, so a step
 * of the new release that reads a setting the release adds is written beside its declaration.
 *
 * The caller reads the parts on disk with the parser's one pattern (`FRONTMATTER`, src/step/step.ts), keeps the frontmatter's other keys,
 * and says, for each list given, whether it is the disk's (`same`): lists compared whole, which the laws take as given. Whether what is
 * written may be written (a description, on one line) is `workflowPageRefusal`'s, asked after.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Need, WorkflowSetting } from 'objects';

/** A thing a run of the workflow takes, as its page writes it: its name, what it is, and whether a run may start without it. */
export type PageTake = {
  readonly name: string;
  readonly description: string;
  readonly optional: boolean;
};

/** A setting the workflow declares, as its page writes it: its name, then its type, what it is for, its default and its group. */
export type PageSetting = { readonly name: string } & WorkflowSetting;

/**
 * A workflow's page as its spec says it: its description line, its machine needs, what a run takes, what it hands back, the settings it
 * declares and its body, each none where it says none.
 */
export type WorkflowPage = {
  readonly description: string | null;
  readonly needs: readonly Need[];
  readonly takes: readonly PageTake[];
  readonly handsBack: readonly string[];
  readonly settings: readonly PageSetting[];
  readonly body: string | null;
};

/** The parts a write gives, each left out (undefined) to keep the page's own. */
export type WorkflowPageGiven = {
  readonly description?: string | null;
  readonly needs?: readonly Need[];
  readonly takes?: readonly PageTake[];
  readonly handsBack?: readonly string[];
  readonly settings?: readonly PageSetting[];
  readonly body?: string | null;
};

/** For each list a write gives, whether it is the one on disk, compared whole by the caller. */
export type PageListsSame = {
  readonly needs: boolean;
  readonly takes: boolean;
  readonly handsBack: boolean;
  readonly settings: boolean;
};

const descriptionKept = (disk: WorkflowPage, given: WorkflowPageGiven) =>
  given.description === undefined || given.description === disk.description;
const bodyKept = (disk: WorkflowPage, given: WorkflowPageGiven) => given.body === undefined || given.body === disk.body;
const needsKept = (given: WorkflowPageGiven, same: PageListsSame) => given.needs === undefined || same.needs;
const takesKept = (given: WorkflowPageGiven, same: PageListsSame) => given.takes === undefined || same.takes;
const handsBackKept = (given: WorkflowPageGiven, same: PageListsSame) => given.handsBack === undefined || same.handsBack;
const settingsKept = (given: WorkflowPageGiven, same: PageListsSame) => given.settings === undefined || same.settings;
/**
 * As many items, the part of "the same list" tsverify proves: it models no identity between two lists or two records, so that each item
 * written is the one asked, in its order, is held by a test (test/workflow.test.ts).
 */
const asMany = (written: readonly unknown[], asked: readonly unknown[]) => written.length === asked.length;

const workflowPageWrittenSpec = spec<(disk: WorkflowPage, given: WorkflowPageGiven, same: PageListsSame) => WorkflowPage | undefined>({
  ensures: {
    writesExactlyWhenAPartChanges: {
      description:
        'A write writes the page exactly when a part it gives differs from the one on disk: given none, or only what the disk says, it writes nothing',
      condition: ({ input: [disk, given, same], output }) =>
        (output === undefined) ===
        (descriptionKept(disk, given) &&
          bodyKept(disk, given) &&
          needsKept(given, same) &&
          takesKept(given, same) &&
          handsBackKept(given, same) &&
          settingsKept(given, same)),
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
      condition: ({ input: [, given], output }) => output === undefined || given.needs === undefined || asMany(output.needs, given.needs),
    },
    leftOutNeedsKept: {
      description: "Needs the write leaves out are as many as the page's own",
      condition: ({ input: [disk, given], output }) =>
        output === undefined || given.needs !== undefined || asMany(output.needs, disk.needs),
    },
    givenTakesWritten: {
      description: 'What a run takes, given by the write, is as many things as written, an empty list taking them away',
      condition: ({ input: [, given], output }) => output === undefined || given.takes === undefined || asMany(output.takes, given.takes),
    },
    leftOutTakesKept: {
      description: "What a run takes, left out by the write, is as many things as the page's own",
      condition: ({ input: [disk, given], output }) =>
        output === undefined || given.takes !== undefined || asMany(output.takes, disk.takes),
    },
    givenHandsBackWritten: {
      description: 'What the workflow hands back, given by the write, is as many things as written, an empty list taking them away',
      condition: ({ input: [, given], output }) =>
        output === undefined || given.handsBack === undefined || asMany(output.handsBack, given.handsBack),
    },
    leftOutHandsBackKept: {
      description: "What the workflow hands back, left out by the write, is as many things as the page's own",
      condition: ({ input: [disk, given], output }) =>
        output === undefined || given.handsBack !== undefined || asMany(output.handsBack, disk.handsBack),
    },
    givenSettingsWritten: {
      description: 'Settings the write gives are as many as written, an empty list taking them away',
      condition: ({ input: [, given], output }) =>
        output === undefined || given.settings === undefined || asMany(output.settings, given.settings),
    },
    leftOutSettingsKept: {
      description: "Settings the write leaves out are as many as the page's own",
      condition: ({ input: [disk, given], output }) =>
        output === undefined || given.settings !== undefined || asMany(output.settings, disk.settings),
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
