/**
 * A workflow's folder as the Files tab lists it (`workflowFilesTree`, src/lib/workflowFiles.ts), ordered by use: WORKFLOW.md first, then
 * each node's own file in the workflow's order, each with the files it uses under it (the schema its `output:` names, and the agent the
 * factory hires into it or its file names, with that agent's own schema under the agent), then the folder's files no node uses, at the
 * foot with no word. A file two nodes use is listed under each. And which row the address opens (`openedFile`, the same file): the row
 * the address names, else the first; and the node whose own file that is, which the map marks.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { NodeKind } from 'objects';

/** The agent a node uses: its name, the key that points to it, its file's name in its own folder and the schema its `output:` names. */
export type AgentUse = { name: string; key: 'hired' | 'agent'; file: string; output: string | null };

/** One node of the workflow, as the tree is handed it: its name, its kind, the schema its own `output:` names, and the agent it uses. */
export type NodeUse = { name: string; kind: NodeKind; output: string | null; agent: AgentUse | null };

/** What the tree is built from: every file directly in the folder by its path, and the nodes in the workflow's order. */
export type FilesAsked = { files: readonly string[]; nodes: readonly NodeUse[] };

/**
 * One row of the tree: its `id`, unique among the rows; the file's path in its folder; the agent whose folder holds it (null for the
 * workflow's); how deep it sits; the node whose own file it is (null for any other); and the one served word it carries — a node's kind,
 * the key that points to a nested file — null for WORKFLOW.md and the foot; and the node whose rows it sits under (null at the top),
 * which tells the copies of a file two nodes use apart.
 */
export type FileRow = {
  id: string;
  file: string;
  agent: string | null;
  depth: 0 | 1 | 2;
  node: string | null;
  under: string | null;
  word: string | null;
};

/**
 * What the address asks open: a file's path, the agent whose folder holds it (none for the workflow's), and the node it sits under where a
 * file two nodes use is listed under each (none names the first).
 */
export type FileAsked = { file?: string; agent?: string; under?: string };

/** The row the address opens, by its id, and the node whose own file it is (null where it is none's). */
export type Opened = { id: string; node: string | null };

/** Whether `row` is the file `asked` names, under the node it names where it names one. */
const names = (row: FileRow, asked: FileAsked) =>
  row.file === asked.file && row.agent === (asked.agent ?? null) && (asked.under === undefined || row.under === asked.under);

/** Whether `list` holds no name twice. */
const distinct = (list: readonly string[]) => list.every((item, at) => list.slice(0, at).every((before) => before !== item));

/**
 * `workflowFilesTree`'s type, which src/lib/workflowFiles.ts takes. Its laws are held by `test/workflow-files.test.ts`: tsverify's
 * solver runs out of memory over them at every bound (arrays of records of arrays), so they are asserted over generated inputs.
 */
export type WorkflowFilesTree = (asked: FilesAsked) => FileRow[];

const openedFileSpec = spec<(rows: readonly FileRow[], asked: FileAsked) => Opened>({
  requires: ({ input: [rows] }) => rows.length > 0 && distinct(rows.map((row) => row.id)),
  ensures: {
    withinTheRows: {
      description: 'The row opened is one of the rows',
      condition: ({ input: [rows], output }) => rows.some((row) => row.id === output.id),
    },
    theAsked: {
      description: 'Where a row is the file the address names (under the node it names), the first such row is opened',
      condition: ({ input: [rows, asked], output }) =>
        !rows.some((row) => names(row, asked)) || rows.filter((row) => names(row, asked)).at(0)?.id === output.id,
    },
    elseTheFirst: {
      description: 'Where no row is the file the address names, or it names none, the first row is opened',
      condition: ({ input: [rows, asked], output }) => rows.some((row) => names(row, asked)) || rows.at(0)?.id === output.id,
    },
    marksItsNode: {
      description: "The map marks the node whose own file is open, and none for a file that is no node's",
      condition: ({ input: [rows], output }) => rows.some((row) => row.id === output.id && row.node === output.node),
    },
  },
});

/** `openedFile`'s type, which src/lib/workflowFiles.ts takes. */
export type OpenedFile = Implementation<typeof openedFileSpec>;
