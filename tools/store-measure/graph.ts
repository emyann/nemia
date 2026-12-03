/**
 * A V8 heap snapshot read as a graph: `snapshotRead(file)` streams the `.heapsnapshot` into typed arrays, and `retainedOf(graph)` works
 * out each node's dominator and retained size, as DevTools does. A snapshot of a multi-gigabyte heap is far past the largest string
 * `JSON.parse` takes, so the file is never one string: its `snapshot` header alone is parsed as JSON, its `nodes` and `edges` are
 * counted out digit by digit into `Uint32Array`s, and its `strings` are parsed one at a time. Node documents the format as V8's own and
 * undocumented, so no field's position is assumed: each is looked up by name in the file's own `snapshot.meta`.
 *
 * Every number of a node or an edge is held in 32 bits, which a node's size, id and index each fit; the retained sizes are doubles.
 */
import fs from 'node:fs';

/** The offsets of each field in a node's row of `Graph.nodes`. */
type NodeAt = { type: number; name: number; id: number; selfSize: number; edgeCount: number };

/** The offsets of each field in an edge's row of `Graph.edges`. */
type EdgeAt = { type: number; name: number; to: number };

/** A snapshot read: its rows, its strings and the layout the file's own meta gave. */
export type Graph = {
  nodes: Uint32Array;
  edges: Uint32Array;
  strings: string[];
  nodeStride: number;
  edgeStride: number;
  nodeAt: NodeAt;
  edgeAt: EdgeAt;
  nodeTypes: string[];
  edgeTypes: string[];
  count: number;
  firstEdge: Uint32Array;
};

/** What a node is not reached by, in the dominator tree's arrays. */
export const NONE = 0xffffffff;

type Meta = {
  snapshot: {
    meta: { node_fields: string[]; node_types: [string[]]; edge_fields: string[]; edge_types: [string[]] };
    node_count: number;
    edge_count: number;
  };
};

const at = (fields: string[], name: string) => {
  const found = fields.indexOf(name);
  if (found < 0) throw new Error(`the snapshot's meta has no field ${name}: its layout is not one this reader knows`);
  return found;
};

/** The state of the stream's reading: where in the JSON it is, and what it fills. */
class Lexer {
  depth = 0;
  key = '';
  inString = false;
  escaped = false;
  scratch = new Uint8Array(1 << 16);
  length = 0;
  captured: number[] = [];
  capturing = false;
  sink: Uint32Array | null = null;
  position = 0;
  filled: Record<string, number> = {};
  number = 0;
  inNumber = false;
  strings: string[] = [];
  nodes = new Uint32Array(0);
  edges = new Uint32Array(0);
  meta: Meta | undefined;

  feed(chunk: Buffer) {
    for (let i = 0; i < chunk.length; i++) {
      const b = chunk[i] as number;
      if (this.capturing) this.captured.push(b);
      if (this.inString) this.stringByte(b);
      else this.plainByte(b);
    }
  }

  private plainByte(b: number) {
    if (b === 0x22) {
      this.inString = true;
      this.length = 0;
    } else if (b >= 0x30 && b <= 0x39) {
      if (this.sink !== null) {
        this.number = this.number * 10 + (b - 0x30);
        this.inNumber = true;
      }
    } else if (b === 0x7b || b === 0x5b) this.opened(b);
    else if (b === 0x7d || b === 0x5d) this.closed();
    else if (b === 0x2c) this.flush();
  }

  private flush() {
    if (!this.inNumber || this.sink === null) return;
    this.sink[this.position++] = this.number;
    this.number = 0;
    this.inNumber = false;
  }

  private opened(b: number) {
    this.depth++;
    if (this.depth === 2 && b === 0x7b && this.key === 'snapshot') {
      this.capturing = true;
      this.captured = [b];
    } else if (this.depth === 2 && b === 0x5b) {
      this.sink = this.key === 'nodes' ? this.nodes : this.key === 'edges' ? this.edges : null;
      this.position = 0;
    }
  }

  private closed() {
    this.flush();
    this.depth--;
    if (this.depth === 1 && this.capturing) this.header();
    if (this.depth === 1 && this.sink !== null) {
      this.filled[this.key] = this.position;
      this.sink = null;
    }
  }

  private header() {
    this.capturing = false;
    this.meta = JSON.parse(`{"snapshot":${Buffer.from(this.captured).toString('utf8')}}`) as Meta;
    this.captured = [];
    const { meta, node_count, edge_count } = this.meta.snapshot;
    this.nodes = new Uint32Array(node_count * meta.node_fields.length);
    this.edges = new Uint32Array(edge_count * meta.edge_fields.length);
  }

  private stringByte(b: number) {
    if (this.escaped) this.escaped = false;
    else if (b === 0x5c) this.escaped = true;
    else if (b === 0x22) return this.stringEnd();
    if (this.length === this.scratch.length) {
      const grown = new Uint8Array(this.scratch.length * 2);
      grown.set(this.scratch);
      this.scratch = grown;
    }
    this.scratch[this.length++] = b;
  }

  private stringEnd() {
    this.inString = false;
    if (this.depth === 2 && this.key === 'strings') this.strings.push(this.text());
    else if (this.depth === 1) this.key = this.text();
  }

  private text() {
    const raw = Buffer.from(this.scratch.buffer, 0, this.length).toString('utf8');
    return raw.includes('\\') ? (JSON.parse(`"${raw}"`) as string) : raw;
  }
}

/**
 * The snapshot in `file`, read as a graph.
 * @param file The `.heapsnapshot` file `v8.writeHeapSnapshot` wrote.
 */
export async function snapshotRead(file: string) {
  const lexer = new Lexer();
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 22 })) lexer.feed(chunk as Buffer);
  const header = lexer.meta?.snapshot;
  if (header === undefined) throw new Error(`${file} holds no snapshot header: write it with v8.writeHeapSnapshot`);
  const { node_fields: nf, edge_fields: ef } = header.meta;
  if (lexer.filled.edges !== lexer.edges.length || lexer.filled.nodes !== lexer.nodes.length)
    throw new Error(`${file} is cut short: its rows are fewer than its header says; write it again`);
  const nodeAt = {
    type: at(nf, 'type'),
    name: at(nf, 'name'),
    id: at(nf, 'id'),
    selfSize: at(nf, 'self_size'),
    edgeCount: at(nf, 'edge_count'),
  };
  const edgeAt = { type: at(ef, 'type'), name: at(ef, 'name_or_index'), to: at(ef, 'to_node') };
  const firstEdge = new Uint32Array(header.node_count + 1);
  for (let i = 0; i < header.node_count; i++)
    firstEdge[i + 1] = (firstEdge[i] as number) + (lexer.nodes[i * nf.length + nodeAt.edgeCount] as number);
  return {
    nodes: lexer.nodes,
    edges: lexer.edges,
    strings: lexer.strings,
    nodeStride: nf.length,
    edgeStride: ef.length,
    nodeAt,
    edgeAt,
    nodeTypes: header.meta.node_types[0],
    edgeTypes: header.meta.edge_types[0],
    count: header.node_count,
    firstEdge,
  } satisfies Graph;
}

/**
 * The edges that retain, as DevTools counts them: all but the weak ones and the shortcuts, which only name what another edge holds.
 * @param graph The snapshot.
 */
export function essentialOf(graph: Graph) {
  const weak = graph.edgeTypes.indexOf('weak');
  const shortcut = graph.edgeTypes.indexOf('shortcut');
  return (edge: number) => {
    const type = graph.edges[edge * graph.edgeStride + graph.edgeAt.type];
    return type !== weak && type !== shortcut;
  };
}

/** The node an edge points at. */
export const targetOf = (graph: Graph, edge: number) =>
  (graph.edges[edge * graph.edgeStride + graph.edgeAt.to] as number) / graph.nodeStride;

/** The nodes of the graph in postorder from the root over essential edges, and each node's place in it (NONE where it is not reached). */
function postorderOf(graph: Graph, essential: (edge: number) => boolean) {
  const order = new Uint32Array(graph.count);
  const place = new Uint32Array(graph.count).fill(NONE);
  const state = new Uint8Array(graph.count);
  const cursor = Uint32Array.from(graph.firstEdge.subarray(0, graph.count));
  const stack = new Uint32Array(graph.count);
  let top = 1;
  let done = 0;
  state[0] = 1;
  const next = (n: number) => {
    for (let edge = cursor[n] as number; edge < (graph.firstEdge[n + 1] as number); edge = cursor[n] as number) {
      cursor[n] = edge + 1;
      const to = targetOf(graph, edge);
      if (essential(edge) && state[to] === 0) return to;
    }
    return NONE;
  };
  while (top > 0) {
    const n = stack[top - 1] as number;
    const to = next(n);
    if (to !== NONE) {
      state[to] = 1;
      stack[top++] = to;
    } else {
      place[n] = done;
      order[done++] = n;
      top--;
    }
  }
  return { order: order.subarray(0, done), place };
}

/** Calls `visit(from, to)` for each essential edge of each node the postorder reached. */
function eachEssential(graph: Graph, essential: (edge: number) => boolean, place: Uint32Array, visit: (from: number, to: number) => void) {
  for (let n = 0; n < graph.count; n++) {
    if (place[n] === NONE) continue;
    for (let e = graph.firstEdge[n] as number; e < (graph.firstEdge[n + 1] as number); e++) if (essential(e)) visit(n, targetOf(graph, e));
  }
}

/** Each node's predecessors over essential edges, in compressed rows: `starts[n]..starts[n + 1]` of `preds`. */
function predecessorsOf(graph: Graph, essential: (edge: number) => boolean, place: Uint32Array) {
  const starts = new Uint32Array(graph.count + 2);
  eachEssential(graph, essential, place, (_from, to) => {
    starts[to + 2]++;
  });
  for (let n = 2; n < starts.length; n++) starts[n] = (starts[n] as number) + (starts[n - 1] as number);
  const preds = new Uint32Array(starts[starts.length - 1] as number);
  eachEssential(graph, essential, place, (from, to) => {
    preds[(starts[to + 1] as number)++] = from;
  });
  return { starts, preds };
}

/** The immediate dominator of each postorder place, by Cooper, Harvey and Kennedy's iteration over reverse postorder. */
function dominatorsOf(order: Uint32Array, place: Uint32Array, rows: ReturnType<typeof predecessorsOf>) {
  const doms = new Int32Array(order.length).fill(-1);
  const last = order.length - 1;
  doms[last] = last;
  const meet = (a: number, b: number) => {
    while (a !== b) {
      while (a < b) a = doms[a] as number;
      while (b < a) b = doms[b] as number;
    }
    return a;
  };
  const best = (n: number) => {
    let found = -1;
    for (let p = rows.starts[n] as number; p < (rows.starts[n + 1] as number); p++) {
      const at = place[rows.preds[p] as number] as number;
      if (doms[at] !== -1) found = found === -1 ? at : meet(at, found);
    }
    return found;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (let i = last - 1; i >= 0; i--) {
      const found = best(order[i] as number);
      if (found !== doms[i]) {
        doms[i] = found;
        changed = true;
      }
    }
  }
  return doms;
}

/** What the dominator tree says of a graph: each node's immediate dominator (NONE for the root, or unreached) and retained bytes. */
export type Retained = { idom: Uint32Array; retained: Float64Array };

/**
 * Each node's immediate dominator and retained size: its own size and that of every node only it holds alive.
 * @param graph The snapshot.
 */
export function retainedOf(graph: Graph) {
  const essential = essentialOf(graph);
  const { order, place } = postorderOf(graph, essential);
  const doms = dominatorsOf(order, place, predecessorsOf(graph, essential, place));
  const idom = new Uint32Array(graph.count).fill(NONE);
  const retained = new Float64Array(graph.count);
  for (let i = 0; i < order.length; i++) {
    const n = order[i] as number;
    retained[n] = graph.nodes[n * graph.nodeStride + graph.nodeAt.selfSize] as number;
  }
  for (let i = 0; i < order.length - 1; i++) {
    const n = order[i] as number;
    const d = order[doms[i] as number] as number;
    idom[n] = d;
    retained[d] = (retained[d] as number) + (retained[n] as number);
  }
  return { idom, retained } satisfies Retained;
}
