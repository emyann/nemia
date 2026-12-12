/**
 * A workflow's folder as the Files tab lists it (`workflowFilesTree`, src/lib/workflowFiles.ts), ordered by use: WORKFLOW.md first, then
 * each node's own file in the workflow's order, each with the files it uses under it (the schema its `output:` names, and the agent the
 * factory hires into it or its file names, with that agent's own schema under the agent), then the folder's files no node uses, at the
 * foot with no word. A file two nodes use is listed under each. And which row the address opens (`openedFile`, the same file): the row
 * the address names, else the first; and the node whose own file that is, which the map marks.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { NodeKind } from 'objects';

/** The workflow's page, listed first wherever the folder has one. */
const PAGE = 'WORKFLOW.md';

/** The agent a node uses: its name, the key that points to it, its file's name in its own folder and the schema its `output:` names. */
export type AgentUse = { name: string; key: 'hired' | 'agent'; file: string; output: string | null };

/** One node of the workflow, as the tree is handed it: its name, its kind, the schema its own `output:` names, and the agent it uses. */
export type NodeUse = { name: string; kind: NodeKind; output: string | null; agent: AgentUse | null };

/** What the tree is built from: every file directly in the folder by its path, and the nodes in the workflow's order. */
export type FilesAsked = { files: readonly string[]; nodes: readonly NodeUse[] };

/**
 * One row of the tree: its `id`, unique among the rows; the file's path in its folder; the agent whose folder holds it (null for the
 * workflow's); how deep it sits; the node whose own file it is (null for any other); and the one served word it carries — a node's kind,
 * the key that points to a nested file — null for WORKFLOW.md and the foot.
 */
export type FileRow = {
  id: string;
  file: string;
  agent: string | null;
  depth: 0 | 1 | 2;
  node: string | null;
  word: string | null;
};

/** What the address asks open: a file's path, and the agent whose folder holds it (none for the workflow's). */
export type FileAsked = { file?: string; agent?: string };

/** The row the address opens, by its place among the rows, and the node whose own file it is (null where it is none's). */
export type Opened = { at: number; node: string | null };

const ownFile = (node: NodeUse) => `${node.name}.md`;

/** Whether a node uses `file` of the folder: as its own file, or as the schema its `output:` names. */
const usedBy = (nodes: readonly NodeUse[], file: string) => nodes.some((node) => ownFile(node) === file || node.output === file);

/** The place of the row that is `name`'s own file; -1 where none is. */
const rowOf = (rows: readonly FileRow[], name: string) => rows.findIndex((row) => row.node === name);

/** The rows under the row at `at`: those after it, up to the next row at the top. */
const under = (rows: readonly FileRow[], at: number) => {
  const after = rows.slice(at + 1);
  const end = after.findIndex((row) => row.depth === 0);
  return end === -1 ? after : after.slice(0, end);
};

/** Whether `row` is the file `asked` names. */
const names = (row: FileRow, asked: FileAsked) => row.file === asked.file && row.agent === (asked.agent ?? null);

const workflowFilesTreeSpec = spec<(asked: FilesAsked) => FileRow[]>({
  requires: ({ input: [{ files, nodes }] }) =>
    files.every((file, i) => files.indexOf(file) === i) &&
    nodes.every((node, i) => nodes.findIndex((other) => other.name === node.name) === i) &&
    nodes.every((node) => files.includes(ownFile(node))),
  ensures: {
    idsUnique: {
      description: 'No two rows share an id, so a file listed under two nodes is two rows',
      condition: ({ output }) => output.every((row, i) => output.findIndex((other) => other.id === row.id) === i),
    },
    pageFirst: {
      description: 'A folder with WORKFLOW.md lists it first, at the top, with no word',
      condition: ({ input: [{ files }], output }) =>
        !files.includes(PAGE) ||
        (output.at(0)?.file === PAGE &&
          output.at(0)?.agent === null &&
          output.at(0)?.depth === 0 &&
          output.at(0)?.node === null &&
          output.at(0)?.word === null),
    },
    eachNodeItsFile: {
      description: "Each node's own file is one row at the top, carrying the node's kind",
      condition: ({ input: [{ nodes }], output }) =>
        nodes.every(
          (node) =>
            output.filter((row) => row.node === node.name).length === 1 &&
            output.some(
              (row) =>
                row.node === node.name &&
                row.file === ownFile(node) &&
                row.agent === null &&
                row.depth === 0 &&
                row.word === node.kind,
            ),
        ),
    },
    nodesInOrder: {
      description: "The nodes' files are listed in the workflow's order",
      condition: ({ input: [{ nodes }], output }) =>
        nodes.every((node, i) => i === 0 || rowOf(output, nodes.at(i - 1)?.name ?? '') < rowOf(output, node.name)),
    },
    outputUnderItsNode: {
      description: "The schema a node's output: names, where the folder has it, is listed under the node, carrying `output`",
      condition: ({ input: [{ files, nodes }], output }) =>
        nodes.every(
          (node) =>
            node.output === null ||
            !files.includes(node.output) ||
            under(output, rowOf(output, node.name)).some(
              (row) => row.file === node.output && row.agent === null && row.depth === 1 && row.word === 'output',
            ),
        ),
    },
    agentUnderItsNode: {
      description: "The agent a node uses is listed under it, carrying the key that points to it, with the agent's schema under the agent",
      condition: ({ input: [{ nodes }], output }) =>
        nodes.every((node) => {
          if (node.agent === null) return true;
          const { name, key, file, output: schema } = node.agent;
          const rows = under(output, rowOf(output, node.name));
          const at = rows.findIndex((row) => row.file === file && row.agent === name && row.depth === 1 && row.word === key);
          if (at === -1) return false;
          const next = rows.at(at + 1);
          return (
            schema === null ||
            (next !== undefined && next.file === schema && next.agent === name && next.depth === 2 && next.word === 'output')
          );
        }),
    },
    unusedAtTheFoot: {
      description: 'A file of the folder no node uses, other than WORKFLOW.md, is listed at the top with no word, after every node',
      condition: ({ input: [{ files, nodes }], output }) =>
        files.every((file) => {
          if (file === PAGE || usedBy(nodes, file)) return true;
          const at = output.findIndex(
            (row) => row.file === file && row.agent === null && row.depth === 0 && row.node === null && row.word === null,
          );
          return at !== -1 && nodes.every((node) => rowOf(output, node.name) < at);
        }),
    },
    onlyWhatIsUsed: {
      description:
        "A row of the workflow's folder names a file it has, and a row at the top that is no node's is WORKFLOW.md or a file no node uses",
      condition: ({ input: [{ files, nodes }], output }) =>
        output.every(
          (row) =>
            row.agent !== null ||
            (files.includes(row.file) &&
              (row.depth !== 0 || row.node !== null || row.file === PAGE || !usedBy(nodes, row.file))),
        ),
    },
  },
});

/** `workflowFilesTree`'s type, which src/lib/workflowFiles.ts takes. */
export type WorkflowFilesTree = Implementation<typeof workflowFilesTreeSpec>;

const openedFileSpec = spec<(rows: readonly FileRow[], asked: FileAsked) => Opened>({
  requires: ({ input: [rows] }) => rows.length > 0,
  ensures: {
    withinTheRows: {
      description: 'The row opened is one of the rows',
      condition: ({ input: [rows], output }) => Number.isInteger(output.at) && output.at >= 0 && output.at < rows.length,
    },
    theAsked: {
      description: 'Where a row is the file the address names, the first such row is opened',
      condition: ({ input: [rows, asked], output }) => {
        const at = rows.findIndex((row) => names(row, asked));
        return at === -1 || output.at === at;
      },
    },
    elseTheFirst: {
      description: 'Where no row is the file the address names, or it names none, the first row is opened',
      condition: ({ input: [rows, asked], output }) => rows.some((row) => names(row, asked)) || output.at === 0,
    },
    marksItsNode: {
      description: "The map marks the node whose own file is open, and none for a file that is no node's",
      condition: ({ input: [rows], output }) => output.node === (rows.at(output.at)?.node ?? null),
    },
  },
});

/** `openedFile`'s type, which src/lib/workflowFiles.ts takes. */
export type OpenedFile = Implementation<typeof openedFileSpec>;
