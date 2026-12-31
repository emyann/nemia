/**
 * What the Template tab draws, worked out of what the api answers for the template a factory applied: the tree's nodes with the words
 * under them, and the readings of the node picked. Pure; the drawing is beside it. It knows no template's names: a node is named by what
 * the template calls it.
 */
import {
  listensWords,
  type AgentList,
  type ProgramList,
  type SkillList,
  type Template,
  type TemplateFiles,
  type WorkflowList,
} from 'objects';
import type { GlyphName } from 'ui/parts';
import type { Factory } from '@/lib/api/factories';
import { itemsOf, outlineOf } from '@/lib/outline';
import { secretsGiven } from '@/lib/secretsGiven';
import { hiresOf, type HireRead, type HireRow, type SettingRead } from '@/lib/template-inspector/templateInspector';
import { NODE_WORDS } from '@/lib/words';

/** Everything the tab reads of the applied template; a read still out is absent. */
export type Applied = {
  template: Template;
  workflows: WorkflowList['items'] | undefined;
  agents: AgentList['items'] | undefined;
  skills: SkillList['items'] | undefined;
  programs: ProgramList['items'] | undefined;
  files: TemplateFiles | undefined;
};

/** One workflow, one agent. */
export type AppliedWorkflow = WorkflowList['items'][number];
export type AppliedAgent = AgentList['items'][number];

/** A node of the tree: its id, name and glyph, the word beside it (null for none), whether the template is empty of it, its children. */
export type TreeNode = {
  id: string;
  name: string;
  glyph: GlyphName;
  word: string | null;
  empty: boolean;
  children: TreeNode[];
};

/** The hires of a record, `<workflow>/<step>` to an agent, as hires in the order the record holds them. */
const hiresRead = (hires: Readonly<Record<string, string>>) =>
  Object.entries(hires).map(([at, agent]) => ({ at, agent }) satisfies HireRead);

/**
 * Who does each step of the template for `factory`: the template's hires and the factory's own, a row each (`hiresOf`).
 * @param template The template the factory applied.
 * @param factory The factory, whose hires may differ.
 */
export const hireRows = (template: Template, factory: Factory) => hiresOf(hiresRead(template.spec.hires), hiresRead(factory.hires));

/**
 * The template's settings as the Settings view reads them: in the order the template declares them, each with its group, the factory's
 * value as text where the factory holds one, and the default as text.
 * @param template The template the factory applied.
 * @param held The settings the factory holds.
 */
export const settingReads = (template: Template, held: Readonly<Record<string, string | number | boolean>>) =>
  Object.entries(template.spec.settings).map(
    ([name, p]) =>
      ({
        name,
        group: p.group ?? null,
        value: held[name] === undefined ? null : String(held[name]),
        fallback: p.default === undefined ? null : String(p.default),
      }) satisfies SettingRead,
  );

/**
 * Whether a step's `gate` key says the step is a gate.
 * @param keys The step's keys, as the api serves them resolved.
 */
const waitsOnPerson = (keys: Readonly<Record<string, unknown>>) => keys.gate !== undefined && keys.gate !== null;

/**
 * What each step of the workflow `w` is and who does it: every node of its graph in the workflow's order, its kind, who does it (the
 * hire of the factory or of the template, else the agent the step names itself), and whether it is a gate.
 * @param w The workflow, as the api lists it.
 * @param rows Who does each step (`hireRows`).
 */
export const stepsOf = (w: AppliedWorkflow, rows: readonly HireRow[]) =>
  w.status.graph.nodes.map((node) => {
    const step = w.status.steps.find((s) => s.name === node.name);
    const hire = rows.find((r) => r.at === `${w.metadata.name}/${node.name}`);
    const named = step?.spec.agent;
    return {
      name: node.name,
      kind: node.kind,
      by: hire?.agent ?? step?.hired ?? (typeof named === 'string' ? named : null),
      hire: hire ?? null,
      gate: step === undefined ? false : waitsOnPerson(step.spec),
    };
  });

/** The folders and files of the template's files, nested by their paths. */
const fileNodes = (files: TemplateFiles | undefined) => {
  const top: TreeNode[] = [];
  for (const file of [...(files?.files ?? [])].sort((a, b) => a.path.localeCompare(b.path))) {
    const parts = file.path.split('/');
    let level = top;
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join('/');
      if (i === parts.length - 1) {
        level.push({ id: `file:${path}`, name: part, glyph: 'doc', word: null, empty: false, children: [] });
        return;
      }
      let folder = level.find((n) => n.id === `folder:${path}`);
      if (folder === undefined) {
        folder = { id: `folder:${path}`, name: part, glyph: 'folder', word: null, empty: false, children: [] };
        level.push(folder);
      }
      level = folder.children;
    });
  }
  return top;
};

/** A branch of the tree: its children, its count, and dimmed where it has none; `items` undefined while its read is out. */
const branch = (id: string, name: string, glyph: GlyphName, items: TreeNode[] | undefined, word: string | null = null) => {
  const children = items ?? [];
  return {
    id,
    name,
    glyph,
    word: items === undefined ? null : children.length === 0 ? 'None' : (word ?? String(children.length)),
    empty: items !== undefined && children.length === 0,
    children,
  };
};

/** A leaf of the tree. */
const leaf = (id: string, name: string, glyph: GlyphName, word: string | null = null) => ({
  id,
  name,
  glyph,
  word,
  empty: false,
  children: [],
});

/**
 * The Rules node: its count where the rules hold bold-led items, `Written` where they are text without them, `None` and dimmed where
 * they are blank, and nothing said while the read is out.
 * @param rules The rules text, undefined while the files are not read.
 */
const rulesNode = (rules: string | undefined) => {
  const blank = rules !== undefined && rules.trim() === '';
  const count = rules === undefined ? 0 : itemsOf(outlineOf(rules)).length;
  const word = rules === undefined ? null : blank ? 'None' : count === 0 ? 'Written' : `${count} ${count === 1 ? 'rule' : 'rules'}`;
  return { ...leaf('rules', 'Rules', 'doc', word), empty: blank } satisfies TreeNode;
};

/**
 * The tree of everything the template brings, for the factory `factory`: the template at its root, then Workflows (each opening to its
 * steps and who does each), Agents, Skills, Programs, Triggers, Access, Settings, Rules, Files and MCP servers. An empty branch has no
 * children and says `None`.
 * @param applied What the api answered of the template.
 * @param factory The factory that applied it.
 */
export const treeOf = (applied: Applied, factory: Factory) => {
  const { template: t } = applied;
  const rows = hireRows(t, factory);
  const reads = settingReads(t, factory.template?.settings ?? {});
  const changed = reads.filter((s) => s.value !== null && s.value !== s.fallback).length;
  const workflows = (applied.workflows ?? []).map((w) => {
    const steps = stepsOf(w, rows);
    return {
      ...leaf(`workflow:${w.metadata.name}`, w.metadata.name, 'workflows', `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`),
      children: steps.map((s) => leaf(`step:${w.metadata.name}/${s.name}`, s.name, 'step', s.kind === 'step' ? s.by : NODE_WORDS[s.kind])),
    };
  });
  const children = [
    branch('workflows', 'Workflows', 'workflows', applied.workflows === undefined ? undefined : workflows),
    branch(
      'agents',
      'Agents',
      'agents',
      applied.agents?.map((a) => leaf(`agent:${a.metadata.name}`, a.metadata.name, 'agents', a.spec.role ?? null)),
    ),
    branch(
      'skills',
      'Skills',
      'skills',
      applied.skills?.map((s) => leaf(`skill:${s.metadata.name}`, s.metadata.name, 'skills')),
    ),
    branch(
      'programs',
      'Programs',
      'program',
      applied.programs?.map((p) => leaf(`program:${p.metadata.name}`, p.metadata.name, 'program')),
    ),
    branch(
      'triggers',
      'Triggers',
      'trigger',
      t.status.triggers.map((x) => leaf(`trigger:${x.name}`, x.name, 'trigger', x.workflow)),
    ),
    branch(
      'access',
      'Access',
      'roles',
      t.status.access.map((p) => leaf(`access:${p}`, p, 'doc')),
    ),
    {
      ...leaf(
        'settings',
        'Settings',
        'settings',
        reads.length === 0 ? 'None' : changed === 0 ? `${reads.length} settings` : `${changed} of ${reads.length} changed`,
      ),
      empty: reads.length === 0,
    },
    rulesNode(applied.files?.rules),
    branch('files', 'Files', 'folder', applied.files === undefined ? undefined : fileNodes(applied.files)),
    branch(
      'mcp',
      'MCP servers',
      'mcp',
      t.status.mcpServers.map((m) => leaf(`mcp:${m}`, m, 'mcp')),
    ),
  ];
  return {
    id: 'template',
    name: t.metadata.name,
    glyph: 'template',
    word: t.spec.version ?? null,
    empty: false,
    children,
  } satisfies TreeNode;
};

/**
 * The node with the id `id` and the nodes above it, outermost first; null where the tree has none.
 * @param node The tree, or a node of it.
 * @param id The id looked for.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
export const pathTo = (node: TreeNode, id: string): TreeNode[] | null => {
  if (node.id === id) return [node];
  for (const child of node.children) {
    const below = pathTo(child, id);
    if (below !== null) return [node, ...below];
  }
  return null;
};

/** A file of the template read: its text, the keys its frontmatter sets and the body under them, or that it is not text. */
export type FileRead =
  | { kind: 'text'; text: string; keys: readonly { key: string; text: string }[]; body: string; markdown: boolean }
  | { kind: 'bytes'; size: number };

/**
 * A file's base64 bytes read as text, UTF-8 and strict: a file that does not decode is not text. A markdown file with frontmatter gives
 * its keys, one `key: value` a line, and the body under them.
 * @param path The file's path, which says whether it is markdown.
 * @param content The file's bytes, base64.
 */
export const readFileOf = (path: string, content: string) => {
  const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { kind: 'bytes', size: bytes.length } satisfies FileRead;
  }
  return readText(path, text);
};

/**
 * The keys a frontmatter sets, each with its whole value: a key's own line, then the indented lines and list items under it, a list
 * joined by commas and any other continuation by spaces, the `>` or `|` of a block scalar dropped.
 * @param front The text between the two `---` lines.
 */
const keysOf = (front: string) => {
  const keys: { key: string; first: string; rest: string[] }[] = [];
  for (const line of front.split(/\r?\n/)) {
    const at = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (at?.[1] !== undefined) keys.push({ key: at[1], first: at[2] ?? '', rest: [] });
    else if (line.trim() !== '') keys.at(-1)?.rest.push(line.trim());
  }
  return keys.map(({ key, first, rest }) => {
    const items = rest.every((r) => r.startsWith('- '));
    const lines = items ? rest.map((r) => r.slice(2).trim()) : rest;
    const head = first === '' || /^[>|][+-]?$/.test(first) ? [] : [first];
    return { key, text: [...head, ...lines].filter((x) => x !== '').join(items && head.length === 0 ? ', ' : ' ') };
  });
};

/**
 * A file's text read: a markdown file with frontmatter gives its keys, one `key: value` a line, and the body under them.
 * @param path The file's path, which says whether it is markdown.
 * @param text The file's text.
 */
export const readText = (path: string, text: string) => {
  const markdown = path.endsWith('.md');
  const front = markdown ? /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text) : null;
  if (front === null) return { kind: 'text', text, keys: [], body: text, markdown } satisfies FileRead;
  const keys = keysOf(front[1] ?? '');
  return { kind: 'text', text, keys, body: front[2] ?? '', markdown } satisfies FileRead;
};

/** What a child of a branch says of itself beside its name, by the kind its id begins with. */
const DETAIL: Readonly<Record<string, (applied: Applied, name: string) => string | null | undefined>> = {
  agent: (applied, name) => {
    const spec = applied.agents?.find((a) => a.metadata.name === name)?.spec;
    return [spec?.role, spec?.description].filter((x) => typeof x === 'string' && x !== '').join(' · ');
  },
  skill: (applied, name) => applied.skills?.find((s) => s.metadata.name === name)?.spec.description,
  program: (applied, name) => {
    const spec = applied.programs?.find((p) => p.metadata.name === name)?.spec;
    if (spec === undefined) return null;
    const heard = listensWords(spec.listens);
    const given = secretsGiven(spec.env);
    return [
      spec.run,
      ...(spec.writes.length > 0 || heard.length === 0 ? [`writes ${spec.writes.join(', ') || 'no condition'}`] : []),
      ...(heard.length > 0 ? [`listens to ${heard.join('; ')}`] : []),
      ...(given.length > 0 ? [`given ${given.join(', ')}`] : []),
    ].join(' · ');
  },
  trigger: (applied, name) => {
    const trigger = applied.template.status.triggers.find((t) => t.name === name);
    return trigger === undefined ? null : `${trigger.labelSelector} → ${trigger.workflow}`;
  },
};

/**
 * The rows a branch lists: what each child of the branch is called and says of itself.
 * @param applied What the api answered of the template.
 * @param node The branch.
 */
export const branchRows = (applied: Applied, node: TreeNode) =>
  node.children.map((child) => {
    const [kind, name] = [child.id.slice(0, Math.max(child.id.indexOf(':'), 0)), child.id.slice(child.id.indexOf(':') + 1)];
    const detail = DETAIL[kind]?.(applied, name) ?? child.word;
    return { id: child.id, name: child.name, detail: detail === null || detail === undefined || detail === '' ? null : detail };
  });
