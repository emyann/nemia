/**
 * The files of a workflow's folder as its Files tab lists them, ordered by use, and the one the address opens; proved by
 * `contracts/workflow-files.contract.ts`. Pure: it knows no workflow, only the nodes and files it is handed.
 */
import { NODE_KINDS, type NodeKind } from 'objects';
import type {
  AgentUse,
  FileAsked,
  FileRow,
  FilesAsked,
  NodeUse,
  OpenedFile,
  WorkflowFilesTree,
} from '../../contracts/workflow-files.contract.ts';
import type { WorkflowListing } from './api/workflows.ts';

/** The workflow's page, listed first wherever the folder has one. */
const PAGE = 'WORKFLOW.md';

/** The file that is the node's own. */
const ownFile = (node: NodeUse) => `${node.name}.md`;

/** Whether a node uses `file`: as its own file, or as the schema its `output:` names. */
const usedBy = (nodes: readonly NodeUse[], file: string) => nodes.some((node) => ownFile(node) === file || node.output === file);

/** The rows of the agent a node uses: its file, and its schema under it. */
const agentRows = (parent: string, under: string, agent: AgentUse) => {
  const id = `${parent}>${agent.file}`;
  const own = { id, file: agent.file, agent: agent.name, depth: 1, node: null, under, word: agent.key } satisfies FileRow;
  if (agent.output === null) return [own];
  return [
    own,
    { id: `${id}>${agent.output}`, file: agent.output, agent: agent.name, depth: 2, node: null, under, word: 'output' } satisfies FileRow,
  ];
};

/** The rows of one node: its own file, the schema its `output:` names where the folder has it, then its agent. */
const nodeRows = (node: NodeUse, files: readonly string[]) => {
  const id = ownFile(node);
  const own = { id, file: id, agent: null, depth: 0, node: node.name, under: null, word: node.kind } satisfies FileRow;
  const schema =
    node.output !== null && files.includes(node.output)
      ? [
          {
            id: `${id}>${node.output}`,
            file: node.output,
            agent: null,
            depth: 1,
            node: null,
            under: node.name,
            word: 'output',
          } satisfies FileRow,
        ]
      : [];
  return [own, ...schema, ...(node.agent === null ? [] : agentRows(id, node.name, node.agent))];
};

/**
 * The folder's files as the tree lists them: WORKFLOW.md, each node's file in the workflow's order with the files it uses under it,
 * then the files no node uses.
 * @param asked The folder's files and the workflow's nodes.
 */
export const workflowFilesTree: WorkflowFilesTree = (asked: FilesAsked) => {
  const { files, nodes } = asked;
  const page = files.includes(PAGE)
    ? [{ id: PAGE, file: PAGE, agent: null, depth: 0, node: null, under: null, word: null } satisfies FileRow]
    : [];
  const foot = files
    .filter((file) => file !== PAGE && !usedBy(nodes, file))
    .map((file) => ({ id: file, file, agent: null, depth: 0, node: null, under: null, word: null }) satisfies FileRow);
  return [...page, ...nodes.flatMap((node) => nodeRows(node, files)), ...foot];
};

/** Whether `row` is the file `asked` names, under the node it names where it names one. */
const names = (row: FileRow, asked: FileAsked) =>
  row.file === asked.file && row.agent === (asked.agent ?? null) && (asked.under === undefined || row.under === asked.under);

/**
 * The row the address opens, and the node the map marks.
 * @param rows The tree's rows.
 * @param asked The file the address names, and the agent whose folder holds it.
 */
export const openedFile: OpenedFile = (rows: readonly FileRow[], asked: FileAsked) => {
  const row = rows.filter((one) => names(one, asked)).at(0) ?? rows.at(0);
  return { id: row?.id ?? '', node: row?.node ?? null };
};

/** A node's kind as its file writes it, `step` where it writes none. */
const kindOf = (keys: Readonly<Record<string, unknown>>) => NODE_KINDS.find((kind) => kind === keys.kind) ?? ('step' satisfies NodeKind);

/** A key's text, null where the file sets none. */
const textOf = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

/**
 * What the tree is built from, read off a workflow's view: its files, and its nodes in the graph's order (a node the graph lacks after
 * them, by name), each with its kind, the schema it names and the agent it uses — the one the factory hires, else the one its file
 * names — with that agent's schema, which the step's served output says.
 * @param workflow The workflow as the board reads it whole.
 */
export const nodeUsesOf = (workflow: WorkflowListing) => {
  const files = [...(workflow.sources ?? []).map(({ path }) => path), ...(workflow.fileTexts ?? []).map(({ path }) => path)];
  const order = workflow.graph.nodes.map((node) => node.name);
  const rank = (name: string) => {
    const at = order.indexOf(name);
    return at === -1 ? order.length : at;
  };
  const nodes = [...workflow.nodes]
    .filter(({ name }) => files.includes(`${name}.md`))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
    .map(({ name, keys }) => {
      const step = workflow.steps.find((one) => one.name === name);
      const hired = step?.hired ?? null;
      const named = textOf(keys.agent);
      const agentName = hired ?? named;
      const owner = Object.values(step?.output?.owners ?? {}).find((declarer) => declarer.by === 'agent');
      const agent: AgentUse | null =
        agentName === null
          ? null
          : { name: agentName, key: hired === null ? 'agent' : 'hired', file: `${agentName}.md`, output: owner?.file ?? null };
      return { name, kind: kindOf(keys), output: textOf(keys.output), agent } satisfies NodeUse;
    });
  return { files, nodes } satisfies FilesAsked;
};
