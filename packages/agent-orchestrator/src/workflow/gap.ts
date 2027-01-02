/**
 * What closes a workflow's handing on: a thing a node reads that a route can skip, a thing made and read by none, a thing the page takes
 * and no node reads, and what a node that starts another workflow hands it against what that workflow's page takes. `gapRefusal`,
 * `gapAt` and `handingRefusal` are pure and proved by `contracts/gap.contract.ts`; `gapWorkflow` and `handings` read a workflow's
 * order for the facts they judge. Nothing is evaluated while a run moves: a declaration is read at load.
 */
import type {
  GapAt,
  GapFound,
  GapRead,
  GapRefusal,
  GapWorkflow,
  Handing,
  HandingRefusal,
  HandingRefused,
} from '../../contracts/gap.contract.ts';
import { consumedOf, readKey } from './flow.ts';
import { conditionOf, producerOf, thingOf, WorkflowError, type StepSpec } from '../step/step.ts';

/** A thing a workflow's page takes: its name, and whether a run may start without it. */
export type Taken = { readonly name: string; readonly optional: boolean };

/** What a workflow's page says of the handing: what a run takes and what it hands back, by name. */
export type PageHanding = { readonly takes: readonly Taken[]; readonly handsBack: readonly string[] };

/** The reader of a started workflow's page: what a run of it takes, or undefined where the workflow is not found beside this one. */
export type StartedTakes = (workflow: string) => readonly Taken[] | undefined;

/** Whether a read takes a field of a taken thing. */
const fieldOfTaken = (r: GapRead) => r.producer === null && r.field;

/**
 * The first gap in a workflow's handing on, or that it closes: a thing handed back that no node produces, a field of a taken thing read,
 * a read whose producer a route can skip, a product nothing reads and the page does not hand back, a taken thing nothing reads.
 * @param w The workflow's nodes in its order, each with what it reads, and its page's takes and what it hands back, each with its facts.
 */
export const gapRefusal: GapRefusal = (w) => {
  const back = w.handsBack.find((b) => !b.produced);
  if (back !== undefined) return { kind: 'handsBackUnproduced', thing: back.thing };
  const field = w.nodes.find((n) => n.reads.some(fieldOfTaken));
  const fieldRead = field?.reads.find(fieldOfTaken);
  if (field !== undefined && fieldRead !== undefined) {
    return { kind: 'fieldOfTaken', node: field.name, thing: fieldRead.thing, key: fieldRead.key };
  }
  const skipping = w.nodes.find((n) => n.reads.some((r) => r.skippable));
  const skipped = skipping?.reads.find((r) => r.skippable);
  if (skipping !== undefined && skipped !== undefined) {
    return { kind: 'skippable', node: skipping.name, thing: skipped.thing, key: skipped.key, producer: skipped.producer ?? '' };
  }
  const unread = w.nodes.find((n) => n.unread);
  if (unread !== undefined) return { kind: 'unread', node: unread.name, thing: unread.produces ?? '' };
  const idle = w.takes.find((t) => !t.read);
  if (idle !== undefined) return { kind: 'takenUnread', thing: idle.thing };
  return { kind: 'closed' };
};

/**
 * Where a gap is mended: the page's `handsBack:` or `takes:`, or, on the node at fault, its `produces:` or the key it reads the thing by.
 * @param gap The first gap, as `gapRefusal` found it.
 */
export const gapAt: GapAt = (gap) => {
  switch (gap.kind) {
    case 'handsBackUnproduced':
      return { on: 'page', key: 'handsBack' };
    case 'takenUnread':
      return { on: 'page', key: 'takes' };
    case 'unread':
      return { on: 'node', node: gap.node, key: 'produces' };
    case 'fieldOfTaken':
    case 'skippable':
      return { on: 'node', node: gap.node, key: gap.key };
  }
};

/**
 * What a node's handing comes to: it hands what the started workflow takes, or the first fault: a required take not handed, a thing
 * handed that is not taken, an optional take the node's workflow has and does not hand.
 * @param h What the node hands, and what the started workflow takes, each with its facts.
 */
export const handingRefusal: HandingRefusal = (h) => {
  const missing = h.takes.find((t) => !t.optional && !t.handed);
  if (missing !== undefined) return { kind: 'missing', take: missing.name };
  const unwanted = h.hands.find((x) => !x.taken);
  if (unwanted !== undefined) return { kind: 'unwanted', thing: unwanted.thing };
  const withheld = h.takes.find((t) => t.optional && !t.handed && t.had);
  if (withheld !== undefined) return { kind: 'withheld', take: withheld.name };
  return { kind: 'hands' };
};

/** The most combinations of routes' answers worked through together: past it a workflow is refused, since no route could be judged. */
const SCENARIOS = 4096;

/** A step with its waits worked out. */
type Ordered = Pick<StepSpec, 'name' | 'after' | 'routes' | 'produces' | 'consumes' | 'forEach' | 'route' | 'workflow' | 'loop'> &
  Partial<Pick<StepSpec, 'kind'>>;

/**
 * Every way the routes can answer, as the set of nodes each leaves running: a node runs where it waits on nothing, or where its condition
 * ran and answered a route that starts it, and at least one node it waits on ran (a node every parent of which was routed off is skipped,
 * and one with a parent that ran runs, as the run reads it).
 * @param steps The workflow's steps, with their waits worked out.
 */
function runnings(steps: readonly Ordered[]) {
  const byName = new Map(steps.map((s) => [s.name, s]));
  const conditions = steps.filter((s) => s.routes !== undefined && Object.keys(s.routes).length > 0);
  const total = conditions.reduce((n, c) => n * Object.keys(c.routes ?? {}).length, 1);
  if (total > SCENARIOS) {
    throw new WorkflowError([
      {
        reason: 'FieldValueInvalid',
        message: `this workflow's conditions answer in ${total} combinations, more than the ${SCENARIOS} a load can judge whether a route skips a node over. Split it into workflows, one for each part of its routing, handed what the next consumes.`,
      },
    ]);
  }
  const answers: Record<string, string>[] = [{}];
  for (const c of conditions) {
    const each = Object.keys(c.routes ?? {});
    const next = answers.flatMap((a) => each.map((route) => ({ ...a, [c.name]: route })));
    answers.length = 0;
    answers.push(...next);
  }
  return answers.map((given) => {
    const memo = new Map<string, boolean>();
    // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it calls itself, so inference cannot give its type
    const ran = (name: string): boolean => {
      const known = memo.get(name);
      if (known !== undefined) return known;
      memo.set(name, false);
      const s = byName.get(name);
      const condition = s === undefined ? undefined : conditionOf(s, steps);
      const started =
        s !== undefined &&
        (condition === undefined || (ran(condition.name) && (condition.routes?.[given[condition.name] ?? ''] ?? []).includes(name))) &&
        (s.after.length === 0 || s.after.some(ran));
      memo.set(name, started);
      return started;
    };
    return new Set(steps.filter((s) => ran(s.name)).map((s) => s.name));
  });
}

/** Every node each of `steps` waits on, directly or through another. */
function upstreams(steps: readonly Ordered[]) {
  const direct = new Map(steps.map((s) => [s.name, s.after]));
  return new Map(
    steps.map((s) => {
      const found = new Set<string>();
      const queue = [...s.after];
      for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
        if (found.has(at)) continue;
        found.add(at);
        queue.push(...(direct.get(at) ?? []));
      }
      return [s.name, found] as const;
    }),
  );
}

/**
 * What `gapRefusal` reads of a workflow: each node with its product and each thing it reads, whether a route can reach it without the
 * thing's producer, and whether it reads a field of it. What a looping step produces is read by the step it runs again, which each round
 * is handed it.
 * @param steps The workflow's steps in its order, with their waits worked out.
 * @param page What the workflow's page takes and hands back.
 */
export function gapWorkflow(steps: readonly Ordered[], page: PageHanding) {
  const running = runnings(steps);
  const skippable = (producer: string, reader: string) => running.some((r) => r.has(reader) && !r.has(producer));
  const taken = page.takes.map((t) => t.name);
  const readThings = new Set(steps.flatMap((s) => consumedOf(s)));
  const madeThings = new Set(steps.flatMap((s) => s.produces ?? []));
  return {
    nodes: steps.map((s) => ({
      name: s.name,
      produces: s.produces ?? null,
      unread: s.produces !== undefined && s.loop === undefined && !readThings.has(s.produces) && !page.handsBack.includes(s.produces),
      reads: consumedOf(s).map((thing) => {
        const producer = taken.includes(thing) ? undefined : producerOf(steps, thing);
        return {
          thing,
          key: readKey(s, thing),
          producer: producer?.name ?? null,
          skippable: producer !== undefined && producer.name !== s.name && skippable(producer.name, s.name),
          field: [s.forEach, s.route?.kind === 'table' ? s.route.from : undefined].some(
            (ref) => ref !== undefined && thingOf(ref) === thing && ref !== thing,
          ),
        } satisfies GapRead;
      }),
    })),
    takes: taken.map((thing) => ({ thing, read: readThings.has(thing) })),
    handsBack: page.handsBack.map((thing) => ({ thing, produced: madeThings.has(thing) })),
  } satisfies GapWorkflow;
}

/**
 * The first node that starts a workflow whose page is found and does not hand it what that page takes, with the fault.
 * @param steps The workflow's steps in its order, with their waits worked out.
 * @param page What the workflow's page takes.
 * @param started The page of a started workflow, by its name.
 */
export function handings(steps: readonly Ordered[], page: PageHanding, started: StartedTakes) {
  const running = runnings(steps);
  const above = upstreams(steps);
  for (const s of steps) {
    if (s.workflow === undefined || s.kind === 'card') continue;
    const takes = started(s.workflow);
    if (takes === undefined) continue;
    const before = above.get(s.name) ?? new Set<string>();
    const had = [
      ...page.takes.map((t) => t.name),
      ...steps.flatMap((p) =>
        p.produces !== undefined && before.has(p.name) && !running.some((r) => r.has(s.name) && !r.has(p.name)) ? [p.produces] : [],
      ),
    ];
    const hands = s.consumes ?? [];
    const refused = handingRefusal({
      hands: hands.map((thing) => ({ thing, taken: takes.some((t) => t.name === thing) })),
      takes: takes.map((t) => ({ ...t, handed: hands.includes(t.name), had: had.includes(t.name) })),
    } satisfies Handing);
    if (refused.kind !== 'hands') return { node: s, workflow: s.workflow, refused };
  }
  return undefined;
}

/**
 * The words that refuse a workflow's handing on, naming the line to write or delete (`gapRefusal`).
 * @param refused The first gap, with the node and the thing it names.
 */
export function gapWords(refused: GapFound) {
  switch (refused.kind) {
    case 'handsBackUnproduced':
      return `WORKFLOW.md: \`handsBack:\` names \`${refused.thing}\`, which no node produces. Write \`produces: ${refused.thing}\` on the node that makes it, or delete ${refused.thing} from \`handsBack:\`.`;
    case 'fieldOfTaken':
      return `${refused.node}: reads a field of \`${refused.thing}\`, which the page takes, and no schema of this workflow says what is in it. Read \`${refused.thing}\` whole (\`consumes: [${refused.thing}]\`), or have a node of this workflow produce what you read.`;
    case 'skippable':
      return `${refused.node}: reads \`${refused.thing}\`, which ${refused.producer} produces, and a route can start ${refused.node} without ${refused.producer}. Route ${refused.node} from the same branch as ${refused.producer}, or stop reading ${refused.thing} in ${refused.node}.`;
    case 'unread':
      return `${refused.node}: \`produces: ${refused.thing}\`, and no node consumes it. Write \`consumes: [${refused.thing}]\` on the node that reads it, list ${refused.thing} in WORKFLOW.md's \`handsBack:\`, or delete the line.`;
    case 'takenUnread':
      return `WORKFLOW.md: \`takes:\` names \`${refused.thing}\`, and no node consumes it. Write \`consumes: [${refused.thing}]\` on the node that reads it, or delete ${refused.thing} from \`takes:\`.`;
  }
}

/**
 * The words that refuse a node's handing, naming the line to write or delete (`handingRefusal`).
 * @param node The node that starts the workflow.
 * @param workflow The workflow it starts.
 * @param refused The first fault, with the thing it names.
 */
export function handingWords(node: string, workflow: string, refused: Exclude<HandingRefused, { kind: 'hands' }>) {
  switch (refused.kind) {
    case 'missing':
      return `${node}: starts ${workflow}, which takes \`${refused.take}\`, and ${node} hands none. Write \`consumes: [${refused.take}]\` on ${node}, or make it \`optional: true\` in ${workflow}'s \`takes:\`.`;
    case 'unwanted':
      return `${node}: hands \`${refused.thing}\` to ${workflow}, which does not take it. Delete it from ${node}'s \`consumes:\`, or declare it in ${workflow}'s WORKFLOW.md \`takes:\`.`;
    case 'withheld':
      return `${node}: starts ${workflow}, which takes \`${refused.take}\`, and this workflow has it before ${node} but does not hand it. Write \`consumes: [${refused.take}]\` on ${node}.`;
  }
}
