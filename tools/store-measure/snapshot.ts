/**
 * What a heap snapshot holds, named: `node tools/store-measure/snapshot.ts <file> [--json <out>]` reads a `.heapsnapshot` (`graph.ts`)
 * and says each registered holder's retained size, the largest objects no registry names, and the strings of 4 KB or more grouped by
 * what points at them and how many copies of one text there are. `heap.ts` writes the snapshot of a copy of the store and reads it
 * through this; a person can read the snapshot of a server's daemon with it alone, which has no registry: each holder is then named by
 * its closure variable and the file of the closure that holds it (`kept in journal.ts`).
 *
 * A holder's label is the deepest of two things on the object's shortest chain from the root: a property of the registry
 * (`globalThis[REGISTRY]`, which a measure fills with the holders it wants named) or a variable of a closure's context, written
 * `<variable> in <file>`, the file being the one the closure was compiled from. A string's field is the nearest property or closure
 * variable on that chain, past the Map's tables and the arrays' slots. A text is identified by the snapshot's interned string and its
 * size, and V8 cuts a string to `--heap-snapshot-string-limit` characters (1024), so `exactStrings` raises it to 1 MiB before a snapshot
 * is written: a text longer than the limit is compared by its first characters and its size alone. Weak edges and shortcuts retain
 * nothing, as DevTools counts them. Exit 2 where it is called with what it cannot read.
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { essentialOf, NONE, retainedOf, snapshotRead, targetOf, type Graph } from './graph.ts';

/** The holder whose entries' fields are walked (`Findings.fields`). */
export const FIELDS_OF = 'informer.runs';

/** The property of the global object a measure fills with its holders, by the names it wants them read under. */
export const REGISTRY = 'storeMeasureHolders';

/** The bytes of a string a snapshot keeps whole: V8 cuts each to 1024 characters by default, which hides how texts differ past that. */
export const exactStrings = () => v8.setFlagsFromString('--heap-snapshot-string-limit=1048576');

/** One holder of the registry: its retained bytes (what freeing it would free), and what it reaches, shared objects included. */
export type Holder = { name: string; retainedMb: number; reachableMb: number; entries?: number };

/** An object no registry entry names: its size, the holder its chain ends in and the chain itself. */
export type Retainer = { name: string; type: string; retainedMb: number; holder: string; chain: string };

/** The strings of one holder's one field: how many, their size, and how many are copies of another's text. */
export type TextGroup = {
  holder: string;
  field: string;
  strings: number;
  mb: number;
  distinct: number;
  copies: number;
  copiedMb: number;
  top: { head: string; bytes: number; copies: number }[];
};

/** A variable of a closure's context, by its label: the most one value of it retains, and how many values are held under that label. */
export type Closure = { holder: string; retainedMb: number; instances: number };

/** One property path of a holder's entries (`value.judged.phase`): what its values retain together, and under how many entries. */
export type Field = { path: string; retainedMb: number; entries: number };

/** What a snapshot said. */
export type Findings = {
  fields?: { holder: string; entries: number; fields: Field[] };
  closures: Closure[];
  nodes: number;
  edges: number;
  holders: Holder[];
  unnamed: Retainer[];
  texts: TextGroup[];
  consStrings: number;
};

/** What `heapFindings` is asked: the registry's property name, the least a text is to be grouped, and how many retainers to keep. */
export type FindOptions = { registry?: string; minTextBytes?: number; top?: number; fields?: string };

type Label = { text: string; registry: boolean };
type Chains = { parent: Uint32Array; via: Uint32Array; label: Uint32Array; labels: Label[] };

const mb = (bytes: number) => Math.round(bytes / 1e3) / 1e3;

const typeName = (graph: Graph, node: number) => graph.nodeTypes[graph.nodes[node * graph.nodeStride + graph.nodeAt.type]];
const nameOf = (graph: Graph, node: number) => graph.strings[graph.nodes[node * graph.nodeStride + graph.nodeAt.name]] ?? '';
const sizeOf = (graph: Graph, node: number) => graph.nodes[node * graph.nodeStride + graph.nodeAt.selfSize];
const edgeType = (graph: Graph, edge: number) => graph.edgeTypes[graph.edges[edge * graph.edgeStride + graph.edgeAt.type]];

/** The name of an edge: a property's, a variable's, an internal slot's, or an array slot's index. */
function edgeName(graph: Graph, edge: number) {
  const raw = graph.edges[edge * graph.edgeStride + graph.edgeAt.name];
  const type = edgeType(graph, edge);
  return type === 'element' || type === 'hidden' ? String(raw) : (graph.strings[raw] ?? '');
}

/** The edges of `node`, as the range `[from, to)` of edge indexes. */
const edgesOf = (graph: Graph, node: number) => [graph.firstEdge[node], graph.firstEdge[node + 1]] as const;

/** The file a closure was compiled from: its `shared` function info's `script`, by the script's file name; `?` where it is not found. */
function fileOf(graph: Graph, closure: number) {
  const slot = (node: number, names: readonly string[]) => {
    const [from, to] = edgesOf(graph, node);
    for (let e = from; e < to; e++) if (edgeType(graph, e) === 'internal' && names.includes(edgeName(graph, e))) return targetOf(graph, e);
    return undefined;
  };
  const info = slot(closure, ['shared']);
  const script = info === undefined ? undefined : slot(info, ['script', 'script_or_debug_info']);
  return script === undefined ? '?' : path.basename(nameOf(graph, script).replace(/^file:\/\//, ''));
}

/** The closure whose context holds `context`, found a few hops up its chain; undefined where none is. */
function closureOf(graph: Graph, chains: Chains, context: number) {
  let n = context;
  for (let hop = 0; hop < 6 && n !== NONE; hop++) {
    if (typeName(graph, n) === 'closure') return n;
    n = chains.parent[n];
  }
  return undefined;
}

/** The registry object: the target of the first property of the global object named `registry`, with the holders it names. */
function registryOf(graph: Graph, registry: string | undefined) {
  const index = registry === undefined ? -1 : graph.strings.indexOf(registry);
  if (index < 0) return undefined;
  const property = graph.edgeTypes.indexOf('property');
  for (let e = 0; e < graph.edges.length / graph.edgeStride; e++) {
    if (
      graph.edges[e * graph.edgeStride + graph.edgeAt.type] !== property ||
      graph.edges[e * graph.edgeStride + graph.edgeAt.name] !== index
    )
      continue;
    const node = targetOf(graph, e);
    const [from, to] = edgesOf(graph, node);
    const holders: { name: string; node: number; edge: number }[] = [];
    for (let h = from; h < to; h++)
      if (edgeType(graph, h) === 'property' && edgeName(graph, h) !== '__proto__')
        holders.push({ name: edgeName(graph, h), node: targetOf(graph, h), edge: h });
    return { node, holders };
  }
  return undefined;
}

/** The label a node takes as `edge` reaches it from `from`: a closure's variable names itself, any other edge keeps its source's label. */
function labelFor(graph: Graph, chains: Chains, from: number, edge: number, ids: Map<string, number>) {
  if (edgeType(graph, edge) !== 'context') return chains.label[from];
  const closure = closureOf(graph, chains, from);
  const text = `${edgeName(graph, edge)} in ${closure === undefined ? '?' : fileOf(graph, closure)}`;
  let id = ids.get(text);
  if (id === undefined) {
    id = chains.labels.push({ text, registry: false }) - 1;
    ids.set(text, id);
  }
  return id;
}

/** Each node's shortest chain from the root, the registry's holders seeded first so what they hold is chained through them. */
function chainsOf(graph: Graph, registry: ReturnType<typeof registryOf>) {
  const essential = essentialOf(graph);
  const chains: Chains = {
    parent: new Uint32Array(graph.count).fill(NONE),
    via: new Uint32Array(graph.count).fill(NONE),
    label: new Uint32Array(graph.count),
    labels: [{ text: '', registry: false }],
  };
  const ids = new Map<string, number>();
  const seen = new Uint8Array(graph.count);
  const queue = new Uint32Array(graph.count);
  let head = 0;
  let tail = 0;
  const push = (node: number) => {
    seen[node] = 1;
    queue[tail++] = node;
  };
  if (registry !== undefined) {
    seen[registry.node] = 1;
    for (const h of registry.holders) {
      if (seen[h.node]) continue;
      chains.labels.push({ text: h.name, registry: true });
      chains.label[h.node] = chains.labels.length - 1;
      chains.parent[h.node] = registry.node;
      chains.via[h.node] = h.edge;
      push(h.node);
    }
  }
  if (!seen[0]) push(0);
  while (head < tail) {
    const n = queue[head++];
    const [from, to] = edgesOf(graph, n);
    for (let e = from; e < to; e++) {
      const t = targetOf(graph, e);
      if (seen[t] || !essential(e)) continue;
      chains.parent[t] = n;
      chains.via[t] = e;
      chains.label[t] = labelFor(graph, chains, n, e, ids);
      push(t);
    }
  }
  return chains;
}

/** The edges a value is held by, not the machinery of its prototypes, shapes and code. */
function ownedOf(graph: Graph) {
  const essential = essentialOf(graph);
  const machinery = new Set([
    '__proto__',
    'constructor',
    'prototype',
    'map',
    'shared',
    'script',
    'native_context',
    'code',
    'feedback_cell',
    'script_or_debug_info',
  ]);
  return (edge: number) =>
    essential(edge) && !(['property', 'internal'].includes(edgeType(graph, edge)) && machinery.has(edgeName(graph, edge)));
}

/** The bytes `node` holds by `owned` edges, itself and what is shared with others included; `stamp` marks what this walk has seen. */
function reachableOf(graph: Graph, owned: (edge: number) => boolean, node: number, stamp: Uint32Array, mark: number) {
  const stack = [node];
  stamp[node] = mark;
  let bytes = 0;
  while (stack.length) {
    const n = stack.pop() as number;
    bytes += sizeOf(graph, n);
    const [from, to] = edgesOf(graph, n);
    for (let e = from; e < to; e++) {
      const t = targetOf(graph, e);
      if (stamp[t] === mark || !owned(e)) continue;
      stamp[t] = mark;
      stack.push(t);
    }
  }
  return bytes;
}

/** The chain of edge names from the root to `node`, its last ten, joined. */
function chainText(graph: Graph, chains: Chains, node: number) {
  const names: string[] = [];
  for (let n = node; chains.parent[n] !== NONE && names.length < 40; n = chains.parent[n]) names.push(edgeName(graph, chains.via[n]));
  return (names.length > 10 ? '… › ' : '') + names.slice(0, 10).reverse().join(' › ');
}

/** The name of the nearest property or closure variable on `node`'s chain, past the Map's tables and the arrays' slots. */
function fieldOf(graph: Graph, chains: Chains, node: number) {
  let n = node;
  for (let hop = 0; hop < 16 && chains.parent[n] !== NONE; hop++) {
    const edge = chains.via[n];
    const type = edgeType(graph, edge);
    if (type === 'property' || type === 'context') return edgeName(graph, edge);
    n = chains.parent[n];
  }
  return '(none)';
}

/** The objects holding most that no registry entry names, nested ones left to the outermost that holds them. */
function unnamedOf(graph: Graph, chains: Chains, dom: ReturnType<typeof retainedOf>, top: number) {
  const least = 256 * 1024;
  const found: number[] = [];
  for (let n = 1; n < graph.count; n++)
    if (dom.retained[n] >= least && typeName(graph, n) === 'object' && !chains.labels[chains.label[n]]?.registry) found.push(n);
  found.sort((a, b) => dom.retained[b] - dom.retained[a]);
  const kept = new Set<number>();
  const out: Retainer[] = [];
  for (const n of found) {
    const d = dom.idom[n];
    if (kept.has(d) && dom.retained[n] > 0.9 * dom.retained[d]) continue;
    kept.add(n);
    out.push({
      name: nameOf(graph, n),
      type: typeName(graph, n),
      retainedMb: mb(dom.retained[n]),
      holder: chains.labels[chains.label[n]]?.text || '(none)',
      chain: chainText(graph, chains, n),
    });
    if (out.length === top) break;
  }
  return out;
}

/** Whether a string is the source of a script or held by a root of the engine's own, which no store text reaches. */
function isScaffolding(graph: Graph, chains: Chains, node: number) {
  const via = chains.via[node];
  const parent = chains.parent[node];
  if (via === NONE || parent === NONE) return false;
  return (edgeType(graph, via) === 'internal' && edgeName(graph, via) === 'source') || typeName(graph, parent) === 'synthetic';
}

/** The values held by variables of closures, by label (`kept in journal.ts`): the largest of each and how many there are. */
function closuresOf(graph: Graph, chains: Chains, dom: ReturnType<typeof retainedOf>, top: number) {
  const found = new Map<string, { most: number; instances: number }>();
  for (let n = 1; n < graph.count; n++) {
    const via = chains.via[n];
    if (via === NONE || edgeType(graph, via) !== 'context') continue;
    const holder = chains.labels[chains.label[n]]?.text ?? '';
    const one = found.get(holder) ?? { most: 0, instances: 0 };
    one.most = Math.max(one.most, dom.retained[n]);
    one.instances++;
    found.set(holder, one);
  }
  return [...found.entries()]
    .map(([holder, one]) => ({ holder, retainedMb: mb(one.most), instances: one.instances }))
    .sort((a, b) => b.retainedMb - a.retainedMb)
    .slice(0, top) satisfies Closure[];
}

type Acc = {
  holder: string;
  field: string;
  strings: number;
  bytes: number;
  texts: Map<string, { head: string; bytes: number; count: number }>;
};

/** The strings of `minBytes` or more, grouped by the holder and field that point at them. */
function textsOf(graph: Graph, chains: Chains, minBytes: number) {
  const groups = new Map<string, Acc>();
  const string = graph.nodeTypes.indexOf('string');
  const cons = graph.nodeTypes.indexOf('concatenated string');
  let consStrings = 0;
  for (let n = 0; n < graph.count; n++) {
    const type = graph.nodes[n * graph.nodeStride + graph.nodeAt.type];
    if (type === cons) consStrings++;
    if (type !== string || sizeOf(graph, n) < minBytes || isScaffolding(graph, chains, n)) continue;
    const holder = chains.labels[chains.label[n]]?.text || '(none)';
    const field = fieldOf(graph, chains, n);
    const group = groups.get(`${holder}\0${field}`) ?? { holder, field, strings: 0, bytes: 0, texts: new Map() };
    groups.set(`${holder}\0${field}`, group);
    const size = sizeOf(graph, n);
    const key = `${graph.nodes[n * graph.nodeStride + graph.nodeAt.name]}:${size}`;
    const text = group.texts.get(key) ?? {
      head: nameOf(graph, n).slice(0, 24).replace(/\s+/g, ' ').replace(/\|/g, '/'),
      bytes: size,
      count: 0,
    };
    text.count++;
    group.texts.set(key, text);
    group.strings++;
    group.bytes += size;
  }
  return { consStrings, groups: [...groups.values()] };
}

const groupOf = (g: Acc) => {
  const texts = [...g.texts.values()];
  const copied = texts.reduce((sum, t) => sum + (t.count - 1) * t.bytes, 0);
  return {
    holder: g.holder,
    field: g.field,
    strings: g.strings,
    mb: mb(g.bytes),
    distinct: texts.length,
    copies: g.strings - texts.length,
    copiedMb: mb(copied),
    top: texts
      .sort((a, b) => b.count - a.count || b.bytes - a.bytes)
      .slice(0, 5)
      .map((t) => ({ head: t.head, bytes: t.bytes, copies: t.count - 1 })),
  } satisfies TextGroup;
};

/** How many property names deep a field's path goes, below an entry; `value.judged` is read one deeper (a judgement's parts). */
const FIELD_DEPTH = 2;

/** The path an edge from a node labelled `here` gives its target: the property's name below the depth asked, else the node's own. */
function fieldPath(graph: Graph, edge: number, here: string) {
  const depth = here === '' ? 0 : here.split('.').length;
  if (edgeType(graph, edge) === 'property' && (depth < FIELD_DEPTH || here === 'value.judged'))
    return here === '' ? edgeName(graph, edge) : `${here}.${edgeName(graph, edge)}`;
  return here === '' ? '(internal)' : here;
}

/**
 * Every node `entry` dominates, each labelled by the shortest chain from the entry that reaches it, `credit`ed to that path. A node is
 * taken once its dominator is, which the chain from the entry reaches first.
 */
function creditedFrom(
  graph: Graph,
  dom: ReturnType<typeof retainedOf>,
  entry: number,
  owned: (edge: number) => boolean,
  credit: (path: string, node: number) => void,
) {
  const label = new Map<number, string>([[entry, '']]);
  const queue = [entry];
  for (let head = 0; head < queue.length; head++) {
    const n = queue[head];
    const here = label.get(n) as string;
    const [from, to] = edgesOf(graph, n);
    for (let e = from; e < to; e++) {
      const target = targetOf(graph, e);
      if (label.has(target) || !owned(e) || !label.has(dom.idom[target])) continue;
      const next = fieldPath(graph, e, here);
      label.set(target, next);
      credit(next, target);
      queue.push(target);
    }
  }
}

/**
 * What each property of the entries of the Map held at `holder` holds, by path from the entry (`run.steps`, `value.views`,
 * `value.judged.read`): every node an entry dominates, so what freeing it would free, is counted once, under the path of the
 * shortest chain from the entry that reaches it, so the rows add up to the entries' retained size and an object two fields share is
 * named for the first. Only the entries' own property edges are walked and nothing is registered, so the dominators stay the measure's
 * own.
 * @param graph The snapshot.
 * @param dom Each node's dominator and retained size.
 * @param holder The Map's node.
 */
function fieldsOf(graph: Graph, dom: ReturnType<typeof retainedOf>, holder: number) {
  const entries: number[] = [];
  const [from, to] = edgesOf(graph, holder);
  for (let e = from; e < to; e++) {
    if (edgeType(graph, e) !== 'internal' || edgeName(graph, e) !== 'table') continue;
    const [tf, tt] = edgesOf(graph, targetOf(graph, e));
    for (let k = tf; k < tt; k++) if (typeName(graph, targetOf(graph, k)) === 'object') entries.push(targetOf(graph, k));
  }
  const owned = ownedOf(graph);
  const found = new Map<string, { bytes: number; count: number }>();
  const credit = (at: string, node: number) => {
    const one = found.get(at) ?? { bytes: 0, count: 0 };
    one.bytes += sizeOf(graph, node);
    one.count++;
    found.set(at, one);
  };
  for (const entry of entries) {
    credit('(entry itself)', entry);
    creditedFrom(graph, dom, entry, owned, credit);
  }
  return {
    entries: entries.length,
    fields: [...found.entries()]
      .map(([at, one]) => ({ path: at, retainedMb: mb(one.bytes), entries: one.count }))
      .sort((x, y) => y.retainedMb - x.retainedMb)
      .slice(0, 40),
  };
}

/**
 * What `graph` holds, named.
 * @param graph The snapshot, read by `snapshotRead`.
 * @param options The registry's property name, the least a grouped text is (4096 bytes) and how many unnamed retainers to keep (25).
 */
export function heapFindings(graph: Graph, options: FindOptions = {}) {
  const { minTextBytes = 4096, top = 25 } = options;
  const registry = registryOf(graph, options.registry);
  const chains = chainsOf(graph, registry);
  const dom = retainedOf(graph);
  const stamp = new Uint32Array(graph.count);
  const owned = ownedOf(graph);
  const holders = (registry?.holders ?? []).map((h, i) => ({
    name: h.name,
    retainedMb: mb(dom.retained[h.node]),
    reachableMb: mb(reachableOf(graph, owned, h.node, stamp, i + 1)),
  }));
  const { consStrings, groups } = textsOf(graph, chains, minTextBytes);
  const walked = registry?.holders.find((h) => h.name === options.fields);
  return {
    ...(walked ? { fields: { holder: walked.name, ...fieldsOf(graph, dom, walked.node) } } : {}),
    nodes: graph.count,
    edges: graph.firstEdge[graph.count],
    holders,
    unnamed: unnamedOf(graph, chains, dom, top),
    closures: closuresOf(graph, chains, dom, 60),
    texts: groups
      .map(groupOf)
      .sort((a, b) => b.mb - a.mb)
      .slice(0, 40),
    consStrings,
  } satisfies Findings;
}

/**
 * The findings as markdown tables.
 * @param findings What `heapFindings` said.
 * @param before The findings of an earlier snapshot: each size is then written `before → now`, `—` where the earlier had none.
 * @param runs How many runs the store held, now and in `before`: the holders table then has a `KB / run` column, a holder's retained size
 *   shared over the runs, `—` where there are none.
 */
export function findingsRendered(
  findings: Pick<Findings, 'holders' | 'unnamed' | 'closures' | 'texts' | 'fields'>,
  before?: Pick<Findings, 'holders' | 'closures' | 'texts' | 'fields'>,
  runs?: { now: number; before?: number },
) {
  const perRun = (mb: number | undefined, count: number | undefined) =>
    mb === undefined || !count ? '—' : ((mb * 1000) / count).toFixed(1);
  const beside = (earlier: number | undefined, now: number) => (before === undefined ? String(now) : `${earlier ?? '—'} → ${now}`);
  const beside2 = (earlier: string, now: string) => (before === undefined ? now : `${earlier} → ${now}`);
  const rows = (head: string, lines: string[][]) => (lines.length ? [head, ...lines.map((l) => `| ${l.join(' | ')} |`)].join('\n') : '');
  return [
    rows(
      `| holder | retained MB | reachable MB | entries${runs ? ' | KB / run' : ''} |\n|---|---|---|---|${runs ? '---|' : ''}`,
      findings.holders.map((h) => {
        const was = before?.holders.find((x) => x.name === h.name);
        const cells = [h.name, beside(was?.retainedMb, h.retainedMb), beside(was?.reachableMb, h.reachableMb), String(h.entries ?? '—')];
        if (runs) cells.push(beside2(perRun(was?.retainedMb, runs.before), perRun(h.retainedMb, runs.now)));
        return cells;
      }),
    ),
    rows(
      `| field of ${findings.fields?.holder ?? ''} | retained MB | KB / entry |\n|---|---|---|`,
      (findings.fields?.fields ?? []).map((f) => {
        const was = before?.fields?.fields.find((x) => x.path === f.path);
        const per = (mb: number | undefined, n: number | undefined) => (mb === undefined || !n ? '—' : ((mb * 1000) / n).toFixed(1));
        return [
          f.path,
          beside(was?.retainedMb, f.retainedMb),
          beside2(per(was?.retainedMb, before?.fields?.entries), per(f.retainedMb, findings.fields?.entries)),
        ];
      }),
    ),
    rows(
      '| unnamed object | retained MB | holder | chain |\n|---|---|---|---|',
      findings.unnamed.map((r) => [r.name, String(r.retainedMb), r.holder, r.chain]),
    ),
    rows(
      '| closure variable | retained MB | values |\n|---|---|---|',
      findings.closures.map((c) => [
        c.holder,
        beside(before?.closures.find((x) => x.holder === c.holder)?.retainedMb, c.retainedMb),
        String(c.instances),
      ]),
    ),
    rows(
      '| holder | field | strings | MB | distinct | copies | copied MB | most copied |\n|---|---|---|---|---|---|---|---|',
      findings.texts.map((t) => {
        const was = before?.texts.find((x) => x.holder === t.holder && x.field === t.field);
        const head = t.top[0] ? `${t.top[0].head} (${t.top[0].copies})` : '—';
        return [
          t.holder,
          t.field,
          String(t.strings),
          beside(was?.mb, t.mb),
          String(t.distinct),
          String(t.copies),
          beside(was?.copiedMb, t.copiedMb),
          head,
        ];
      }),
    ),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments: a snapshot file, and `--json <out>`.
 */
export async function main(args: readonly string[]) {
  const usage = 'usage: node tools/store-measure/snapshot.ts <file.heapsnapshot> [--json <out>]';
  const json = args[1] === '--json' ? args[2] : undefined;
  if (!args[0] || args[0].startsWith('--') || (args.length > 1 && (json === undefined || args.length > 3))) {
    process.stderr.write(`store-measure snapshot: ${usage}\n`);
    return 2;
  }
  if (!fs.existsSync(args[0])) {
    process.stderr.write(`store-measure snapshot: ${args[0]} is not there: name a file v8.writeHeapSnapshot wrote. ${usage}\n`);
    return 2;
  }
  const findings = heapFindings(await snapshotRead(args[0]), { registry: REGISTRY, fields: FIELDS_OF });
  if (json !== undefined) fs.writeFileSync(json, `${JSON.stringify(findings)}\n`);
  else process.stdout.write(`${findingsRendered(findings)}\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
