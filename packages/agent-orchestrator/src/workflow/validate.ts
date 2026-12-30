/**
 * The steps of a folder checked together: `validate` refuses what no one step file shows — a step that waits on one not there, steps that
 * wait on each other, a workspace, a mode or a loop the team cannot run — and `orderSteps`, `upstreamOf`, `fansOut` and `terminalSteps`
 * read the graph the `after` edges draw.
 */
import type { WaitRefused } from '../../contracts/upgrade-apply.contract.ts';
import {
  conditionOf,
  hasChecks,
  LOOP_REPLIES,
  stepChecks,
  stepField,
  stepPlace,
  NODE_KEYS,
  thingOf,
  type FileCause,
  type StepSpec,
  gathered,
  WorkflowError,
} from '../step/step.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { contextText, sessionContext } from '../keys/index.ts';
import { isJoin, joinSource, joinSourceRefusal } from '../joined/index.ts';
import { LINE_NAME } from '../workspace/index.ts';
import { nearTo } from '../near/near.ts';
import { consumedOf, flowGraph, flowNodes, flowOrdered, flowRefusal, readKey, TAKEN } from './flow.ts';
import { gapAt, gapRefusal, gapWords, gapWorkflow, handings, handingWords, type PageHanding, type StartedTakes } from './gap.ts';
import { judgeRefusal, refusedAt, routeRefusal, startsRefusal, type JudgeFence } from '../route/index.ts';
import { fencedItself, writesNothing } from './fence.ts';
import { triggerRuleRefused, triggerRuleWords } from './trigger-rule.ts';
import { loopBefore } from '../gate-files/gate-files.ts';

/**
 * Whether a team works in folders the run makes, with no git repository (`place: folder`): every step says it, or none does
 * (`validate`).
 * @param steps The workflow's steps.
 */
export const isFolderTeam = (steps: readonly Pick<StepSpec, 'place'>[]) =>
  steps.length > 0 && steps.every((s) => stepPlace(s) === 'folder');

/**
 * What `after` reads of a step: its name, the names of the steps it waits on, and the one whose session it continues, which the loader puts
 * among them.
 */
type Waits = { readonly name: string; readonly after: readonly string[]; readonly resume?: string | undefined };

/** The step a line of `s` names and no step has, with those near it among `names`: never `s` itself, nor one it waits on already. */
const stepAbout = (s: Waits, word: string, names: Iterable<string>) =>
  ({
    of: 'value',
    word,
    near: nearTo(
      word,
      [...names].filter((name) => name !== s.name && !s.after.includes(name)),
    ),
  }) satisfies FileCause['about'];

/** The problem of a `resume:` that names no step. */
const resumesNone = (s: Waits, resume: string, names: Iterable<string>) => ({
  reason: 'FieldValueNotFound' as const,
  key: 'resume' as const,
  message: `${s.name}: resumes "${resume}", which is not a step here`,
  about: stepAbout(s, resume, names),
});

/**
 * Why `s` cannot wait as its `after:` and its `resume:` say among the steps named `names` — a name no step has, or its own — with the key
 * that says it, or undefined where it can.
 */
const waitProblem = (s: Waits, names: ReadonlySet<string>) => {
  for (const a of s.after) {
    if (!names.has(a) && a === s.resume) return resumesNone(s, a, names);
    if (!names.has(a))
      return {
        reason: 'FieldValueNotFound' as const,
        key: 'after' as const,
        message: `${s.name}: waits on "${a}", which is not a step here`,
        about: stepAbout(s, a, names),
      };
    if (a === s.name) return { reason: 'FieldValueInvalid' as const, key: 'after' as const, message: `${s.name}: waits on itself` };
  }
  return undefined;
};

/** The words of `waitProblem`. */
const waitRefusal = (s: Waits, names: ReadonlySet<string>) => waitProblem(s, names)?.message;

/**
 * Why the steps do not wait as their `after:` lines say: the first step that waits on a name no step has, or on itself, or undefined
 * where each waits on others of them. One rule, read by `validate` and by the model's `Workflow` (`folder/folder.model.ts`).
 * @param steps Each step's name and the names it waits on.
 */
export function afterRefusal(steps: readonly Waits[]) {
  const names = new Set(steps.map((s) => s.name));
  for (const s of steps) {
    const refused = waitRefusal(s, names);
    if (refused !== undefined) return refused;
  }
  return undefined;
}

/**
 * Why the steps wait on each other, naming them, or undefined where none does: some are left once every step that waits on nothing left
 * is taken away. One rule, read by `validate` and by the model's `Workflow`.
 * @param steps Each step's name and the names it waits on.
 */
export function cycleRefusal(steps: readonly Waits[]) {
  const looped = cycleSteps(steps);
  return looped.length ? `these steps wait on each other: ${looped.join(', ')}` : undefined;
}

/**
 * The names of the steps that wait on each other, sorted, or none where no step does (`cycleRefusal`).
 * @param steps Each step's name and the names it waits on.
 */
export function cycleSteps(steps: readonly Waits[]) {
  const pending = new Map(steps.map((s) => [s.name, new Set(s.after)]));
  for (let moved = true; moved;) {
    moved = false;
    for (const [name, deps] of pending) {
      if (deps.size === 0) {
        pending.delete(name);
        for (const other of pending.values()) other.delete(name);
        moved = true;
      }
    }
  }
  return [...pending.keys()].sort();
}

/**
 * The cause of each step that waits on a name no step has, or on itself: one for each step, naming it and the key that says so
 * (`steps[<name>].after`, or `.resume`), with the step near the name.
 * @param steps Each step's name, the names it waits on and the one it resumes.
 */
export function waitCauses(steps: readonly Waits[]) {
  const names = new Set(steps.map((s) => s.name));
  return steps.flatMap((s) => {
    const problem = waitProblem(s, names);
    if (problem === undefined) return [];
    const { key, ...cause } = problem;
    return [{ ...cause, field: stepField(s.name, key) }];
  });
}

/**
 * The ways a folder of markdown is not a workflow: a step waits on one that does not exist, the steps
 * wait on each other, or a step reads the output of one that has not finished or declares none. All
 * are caught here, before anything is spent.
 *
 * A step's order is worked out from what it consumes, from its condition and from `after:` (`flowOrdered`). A step resumes a session
 * on the harness that made it, never another, and in the one window of its session's whole chain (`sessionContext`). The steps wait on
 * each other when some are left once every step that waits on nothing left is taken away.
 * @param written The workflow's steps, as their files wrote them: a node a route starts waits on its condition without saying so.
 * @param page What the workflow's page takes and hands back; none where it says none.
 * @param started What the workflow a node starts takes, by its name, where its folder is found beside this one; none where not given.
 */
export function validate(written: readonly StepSpec[], page: PageHanding = { takes: [], handsBack: [] }, started?: StartedTakes) {
  refuseStarts(written);
  refuseWaits(written);
  const flow = flowRefusal(
    flowNodes(
      written,
      page.takes.map((t) => t.name),
    ),
  );
  if (flow.kind !== 'flows')
    throw new WorkflowError([
      {
        reason: 'FieldValueInvalid',
        field: stepField(flow.kind === 'twoProducers' ? flow.later : flow.node, flowKey(flow, written)),
        message: flowWords(flow),
        ...(flow.kind === 'unproduced' && { about: thingAbout(flow, written, page) }),
      },
    ]);
  refuseCycle(written);
  const steps = flowOrdered(written);
  const gather = gathered();
  for (const s of steps) {
    if (s.resume) {
      gather.run(() => {
        const target = steps.find((x) => x.name === s.resume);
        if (!target) {
          const { key, ...cause } = resumesNone(
            s,
            s.resume ?? '',
            steps.map((x) => x.name),
          );
          throw new WorkflowError([{ ...cause, field: stepField(s.name, key) }]);
        }
        if ((target.harness ?? 'claude') !== (s.harness ?? 'claude')) {
          throw new WorkflowError([
            {
              reason: 'FieldValueInvalid',
              field: stepField(s.name, undefined),
              message: `${s.name}: resumes ${target.name}, which runs on a different harness (${target.harness ?? 'claude'})`,
            },
          ]);
        }
        const window = sessionContext(target, steps);
        if (s.context !== undefined && s.context !== window) {
          throw new WorkflowError([
            {
              reason: 'FieldValueInvalid',
              field: stepField(s.name, 'context'),
              message: `${s.name}: \`context: ${contextText(s.context)}\`, and it continues ${target.name}'s session, which runs on ${window === undefined ? "the model's whole window" : `\`context: ${contextText(window)}\``}. A session keeps one window: delete the line, and ${s.name} continues on ${target.name}'s${window === undefined ? '' : `, or give ${target.name} the window you meant for both`}.`,
            },
          ]);
        }
      });
    }
  }

  gather.run(() => validateFolder(steps));
  gather.run(() => validateSlot(steps));

  gather.run(() => validateWaits(steps));
  gather.run(() => validateJoins(steps));
  gather.run(() => validateLoops(steps));
  gather.run(() => validateRoutes(steps));
  gather.run(() => validateCommands(steps));
  gather.run(() => validateGateFiles(steps));
  gather.run(() => validateTriggerRules(steps));

  const ordered = orderSteps(steps);
  gather.run(() => refuseGap(ordered, page));
  const handed = started === undefined ? undefined : handings(ordered, page, started);
  if (handed !== undefined)
    gather.run(() => {
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: stepField(handed.node.name, 'consumes'),
          message: handingWords(handed.node.name, handed.workflow, handed.refused),
        },
      ]);
    });
  gather.refused();
}

/**
 * The word a node reads a thing no node produces by, and those near it among the things another node or the page gives, less those it
 * reads already. A `forEach:` and a table's `from:` write `<thing>.<field>`: the word is all of it, and each near one keeps the field.
 * @param refused The fault: the node, and the thing it reads.
 * @param written The workflow's steps, as their files wrote them.
 * @param page What the workflow's page takes.
 */
function thingAbout(refused: { node: string; thing: string }, written: readonly StepSpec[], page: PageHanding) {
  const reader = written.find((s) => s.name === refused.node);
  const read = reader === undefined ? [] : consumedOf(reader);
  const given = [
    ...page.takes.map((t) => t.name),
    ...written.flatMap((s) => (s.produces === undefined || s === reader ? [] : [s.produces])),
  ].filter((thing) => !read.includes(thing));
  const route = reader?.route?.kind === 'table' ? reader.route.from : undefined;
  const word = [reader?.forEach, route].find((ref) => ref !== undefined && thingOf(ref) === refused.thing) ?? refused.thing;
  const field = word.slice(refused.thing.length);
  return { of: 'value', word, near: nearTo(refused.thing, given).map((thing) => `${thing}${field}`) } satisfies FileCause['about'];
}

/** Refuse a workflow whose handing on leaves a gap (`gapRefusal`), at the key of the page or of the node that mends it (`gapAt`). */
function refuseGap(ordered: readonly StepSpec[], page: PageHanding) {
  const gap = gapRefusal(gapWorkflow(ordered, page));
  if (gap.kind === 'closed') return;
  const at = gapAt(gap);
  const field = at.on === 'page' ? `page.${at.key}` : stepField(at.node, at.key);
  throw new WorkflowError([{ reason: 'FieldValueInvalid', field, message: gapWords(gap) }]);
}

/**
 * The key of the node's file a fault of the handing on is about: `output`, `produces`, `after`, or the key a thing no node produces is
 * read by (`readKey`).
 * @param refused The fault, with the node and the thing it names.
 * @param written The workflow's steps, as their files wrote them.
 */
function flowKey(refused: Exclude<ReturnType<typeof flowRefusal>, { kind: 'flows' }>, written: readonly StepSpec[]) {
  switch (refused.kind) {
    case 'unschemed':
      return 'output';
    case 'twoProducers':
      return 'produces';
    case 'coveredAfter':
      return 'after';
    case 'unproduced':
      return readKey(written.find((s) => s.name === refused.node) ?? {}, refused.thing);
  }
}

/**
 * The words that refuse a workflow whose handing on does not flow, naming the line to write or delete (`flowRefusal`).
 * @param refused The fault, with the node and the thing it names.
 */
function flowWords(refused: Exclude<ReturnType<typeof flowRefusal>, { kind: 'flows' }>) {
  switch (refused.kind) {
    case 'unschemed':
      return `${refused.node}: \`produces: ${refused.thing}\`, but ${refused.node} declares no \`output:\`, so nothing types ${refused.thing} and nothing of its closeout travels. Give ${refused.node}.md an \`output:\` schema, or delete the line.`;
    case 'twoProducers':
      if (refused.earlier === TAKEN) {
        return `${refused.later}: \`produces: ${refused.thing}\`, and WORKFLOW.md's \`takes:\` names ${refused.thing} too: a thing has one producer. Give the node another name for it, or delete ${refused.thing} from \`takes:\`.`;
      }
      return `${refused.later}: \`produces: ${refused.thing}\`, and ${refused.earlier} produces ${refused.thing} too: a thing has one producer. Give one of them another name, or delete the line.`;
    case 'unproduced':
      return `${refused.node}: reads \`${refused.thing}\`, which no node produces. Write \`produces: ${refused.thing}\` on the node that makes it, or name a thing a node produces.`;
    case 'coveredAfter':
      return `${refused.node}: \`after: ${refused.after}\` says what the order already works out (${refused.after} is its condition, or produces something it consumes). Delete ${refused.after} from \`after:\`; write \`after:\` only where nothing is handed on.`;
  }
}

/** Refuse the steps that wait on a name no step has, or on themselves: one cause for each (`waitCauses`). */
function refuseWaits(written: readonly StepSpec[]) {
  const [first, ...rest] = waitCauses(written);
  if (first !== undefined) throw new WorkflowError([first, ...rest]);
}

/** Refuse steps that wait on each other: one cause for each step the cycle holds, all in the same words. */
function refuseCycle(written: readonly StepSpec[]) {
  const graph = flowGraph(written);
  const message = cycleRefusal(graph);
  if (message === undefined) return;
  const [first, ...rest] = cycleSteps(graph).map((name) => ({
    reason: 'FieldValueInvalid' as const,
    field: stepField(name, 'after'),
    message,
  }));
  throw new WorkflowError([first ?? { reason: 'FieldValueInvalid', message }, ...rest]);
}

/** Refuse a workflow whose routes start what cannot run (`startsRefusal`). */
const refuseStarts = (written: readonly StepSpec[]) => refuseRouting(startsRefusal(written));

/** Refuse a workflow for what its routing is refused for, at the step and the key it names; nothing where it is not refused. */
function refuseRouting(refused: ReturnType<typeof refusedAt> | undefined) {
  if (refused === undefined) return;
  const { step, key, message } = refused;
  throw new WorkflowError([{ reason: 'FieldValueInvalid', field: stepField(step, key), message }]);
}

/**
 * The keys a command node (`run:`) cannot take, each with why: it runs no session, so it has no instruction of its own and no
 * workspace or session of its own to resume, it is judged by its own exit rather than by checks, and it is a node that runs, not one that
 * routes or files a card.
 */
const COMMAND_REFUSED: readonly [key: keyof StepSpec, why: string][] = [
  ['check', 'its own exit code judges it'],
  ['checks', 'its own exit code judges it'],
  ['resume', 'it continues no session'],
  ['routes', 'a condition is a node of its own'],
  ['route', 'a condition is a node of its own'],
  ['workflow', 'a workflow node starts a run and runs nothing'],
  ['brief', 'a workflow node starts a run and runs nothing'],
  ['forEach', 'a workflow node starts runs and runs nothing'],
  ['loop', 'it asks for no round'],
];

/**
 * The keys a wait node (`waitsFor:`) takes: when it waits, what it waits on, where it stands and whether a person approves it. `checks` is
 * its conditions, laid by the loader.
 */
const WAIT_TAKES: readonly string[] = ['name', 'body', 'kind', 'after', 'gate', 'place', 'waitsFor', 'checks'];

/**
 * The keys of a step's frontmatter that a wait node cannot take, in the order the step names them, each once as the frontmatter
 * holds it: none where the step names no `waitsFor`.
 * @param keys the keys the step's frontmatter holds
 */
export const waitRefused: WaitRefused = (keys) => (keys.includes('waitsFor') ? keys.filter((key) => !WAIT_TAKES.includes(key)) : []);

/**
 * The sentence that refuses a key a wait node cannot take, naming the line to delete.
 * @param step the step's name
 * @param key the key it cannot take
 */
export const waitKeyRefusal = (step: string, key: string) =>
  `${step}: \`waitsFor:\` makes it a wait node, which runs no session and no command, so it takes no \`${key}:\`. Delete the \`${key}:\` line, or the \`waitsFor:\` line to make it a step.`;

/**
 * Refused: a command node (`run:`) with a key it cannot take (`COMMAND_REFUSED`), an instruction of its own, or no `agent:`. A command acts
 * as the agent it names, under a token bound to its try; one with no agent would have no caller but the person's own credential, and a
 * session's token narrowed to reads is not a token the store mints yet, so it is refused until one is.
 */
function validateCommands(steps: readonly StepSpec[]) {
  for (const s of steps) {
    if (s.run === undefined) continue;
    const refused = COMMAND_REFUSED.find(([key]) => s[key] !== undefined);
    if (refused)
      throw new WorkflowError([
        {
          reason: 'FieldValueNotSupported',
          field: stepField(s.name, 'run'),
          message: `${s.name}: \`run:\` makes it a command node, which takes no \`${refused[0]}:\` — ${refused[1]}. Delete the \`${refused[0]}:\` line, or the \`run:\` line to make it a step.`,
        },
      ]);
    if (s.agent === undefined)
      throw new WorkflowError([
        {
          reason: 'FieldValueRequired',
          field: stepField(s.name, 'agent'),
          message: `${s.name}: a command node acts as the agent it names, and this one names none. Add \`agent: <name>\`, the agent whose \`nemia\` calls it makes.`,
        },
      ]);
    const own = typeof s.agent === 'object' ? s.agent.body : s.body;
    if (own.trim())
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: stepField(s.name, 'run'),
          message: `${s.name}: a command node (\`run:\`) runs no session, so nothing reads an instruction: empty ${s.name}.md below its frontmatter, or delete \`run:\` to make it a step.`,
        },
      ]);
  }
}

/**
 * Refused: a wait node (`waitsFor:`) with a key but the four it takes (`after`, `when`, `gate`, `place`), or an instruction of its own, or
 * inside a loop's span. It runs no session and no command, and the conditions are its checks, so a key of a session, a command, a retry or
 * a budget would mean nothing to it. A loop round files its span again, and a wait node's conditions belong to the try they were written
 * for, so a round of it is not built yet.
 */
function validateWaits(steps: readonly StepSpec[]) {
  const inLoop = new Set(steps.filter((s) => s.loop).flatMap((s) => loopSpan(steps, s)));
  for (const s of steps) {
    if (s.waitsFor === undefined) continue;
    const [refused] = waitRefused(NODE_KEYS.filter((key) => s[key] !== undefined));
    if (refused !== undefined)
      throw new WorkflowError([
        { reason: 'FieldValueNotSupported', field: stepField(s.name, refused), message: waitKeyRefusal(s.name, refused) },
      ]);
    if (s.body.trim())
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: stepField(s.name, 'waitsFor'),
          message: `${s.name}: a wait node (\`waitsFor:\`) runs no session, so nothing reads an instruction: empty ${s.name}.md below its frontmatter, or delete \`waitsFor:\` to make it a step.`,
        },
      ]);
    if (inLoop.has(s.name))
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: stepField(s.name, 'waitsFor'),
          message: `${s.name}: a wait node (\`waitsFor:\`) cannot sit in a loop's span, since a round files its steps again and its conditions belong to one try. Move it after the loop.`,
        },
      ]);
  }
}

/**
 * Refused: a join that does not wait for one split of its workflow (`joinSource`), one with an instruction, which nothing reads, or one
 * inside a loop's span, whose round would file its steps again while the runs its split started are started once.
 */
function validateJoins(steps: readonly StepSpec[]) {
  const inLoop = new Set(steps.filter((s) => s.loop).flatMap((s) => loopSpan(steps, s)));
  const nodes = steps.map((s) => ({ name: s.name, splits: s.kind === 'workflow' && s.forEach !== undefined }));
  for (const s of steps.filter(isJoin)) {
    const source = joinSource(s.after, nodes);
    if (source.kind === 'refused')
      throw new WorkflowError([
        { reason: 'FieldValueInvalid', field: stepField(s.name, 'after'), message: joinSourceRefusal(s.name, s.after, source.why) },
      ]);
    if (s.body.trim())
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: stepField(s.name, 'kind'),
          message: `${s.name}: a join runs no session, so nothing reads an instruction: empty ${s.name}.md below its frontmatter, or write the instruction in the step after it.`,
        },
      ]);
    if (inLoop.has(s.name))
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: stepField(s.name, 'kind'),
          message: `${s.name}: a join cannot sit in a loop's span, since a round files its steps again and a split starts its runs once. Move it after the loop.`,
        },
      ]);
  }
}

/**
 * The one way a team cannot work in folders (`place: folder`): some of its steps do not say so.
 *
 * A run is of one kind — a repository run, whose steps work on branches of one repository, or a folder run, which needs no repository — and
 * the kind is the run's, frozen on its record at start (`place`). A loaded step always says its place (`placeRequired`), and one frozen
 * before the key reads as git (`stepPlace`), so a team that says `place: folder` on some steps and not on others would be both. Refused,
 * rather than one of the two guessed.
 */
function validateFolder(steps: readonly StepSpec[]) {
  const placed = steps.filter((s) => s.waitsFor === undefined);
  const folder = placed.filter((s) => stepPlace(s) === 'folder').map((s) => s.name);
  const not = placed.filter((s) => stepPlace(s) !== 'folder').map((s) => s.name);
  if (!folder.length || !not.length) return;
  const message =
    `${folder.join(', ')} ${folder.length > 1 ? 'say' : 'says'} \`place: folder\`, and ${not.join(', ')} ${not.length > 1 ? 'work' : 'works'} on a repository, as \`place: git\` — every step of a team says \`place: folder\`, or none does.` +
    ` A run works in folders it makes, with no git repository, or on branches of one: it cannot do both. Write \`place: folder\` on ${not.join(', ')}, or \`place: git\` on ${folder.join(', ')}.`;
  const [first, ...rest] = [...folder, ...not].map((name) => ({
    reason: 'FieldValueInvalid' as const,
    field: stepField(name, 'place'),
    message,
  }));
  throw new WorkflowError([first ?? { reason: 'FieldValueInvalid', message }, ...rest]);
}

/**
 * The one way a run cannot take no run slot (`slot: none`): its workflow has another step.
 *
 * The cap on runs in flight holds the work this machine does at once. A run outside it is a session that watches the runs inside it —
 * one step, which is how a reader tells the two apart at a glance, and how the machinery does. The line on one step of a workflow of
 * work would take the whole run out of the cap, since a slot is a run's and not a step's, so it is refused here rather than let the
 * run's other steps past the cap with nothing said.
 */
function validateSlot(steps: readonly StepSpec[]) {
  const watcher = steps.find((s) => s.slot === 'none');
  const beside = steps.filter((s) => s !== watcher).map((s) => s.name);
  if (!watcher || !beside.length) return;
  throw new WorkflowError([
    {
      reason: 'FieldValueNotSupported',
      field: stepField(watcher.name, 'slot'),
      message:
        `${watcher.name}: \`slot: none\` takes this step's whole RUN out of the cap on runs in flight (WF_MAX_RUNS), and this workflow has ${beside.join(', ')} beside it` +
        ` — a slot is a run's, not a step's, so ${beside.join(', ')} would run outside the cap too. A run that takes no slot is one step: a session that watches the other runs.` +
        ` Delete the line, or give ${watcher.name} a folder of its own.`,
    },
  ]);
}

/**
 * The steps in the order they run: every step after each step its `after` names, and otherwise in the order they are given — by name,
 * for the steps `loadWorkflows` reads, since a folder lists them so. `resume:` is in `after` already, and `loop:` is the edge back, which
 * orders nothing. Pure.
 *
 * What a run's steps are listed in. In the folder's order, alphabetical, `nemia start`, `nemia get runs`, `nemia decide` and the board
 * read a `plan → implement ⇄ review` workflow as implement, plan, review. The order given breaks a tie, not the name, so a workflow
 * frozen in an order that already runs forward reads as it was frozen: the board lists a run's steps in its record's order, and holds
 * that to `list`'s. It ends on any input, because a record read back is not validated again: an `after` naming a step that is not here
 * orders nothing, and steps that wait on each other go last, as given, rather than nowhere.
 * @param steps The steps, in the order given.
 */
export function orderSteps<S extends Pick<StepSpec, 'name' | 'after'>>(steps: readonly S[]) {
  const names = new Set(steps.map((s) => s.name));
  const order: S[] = [];
  const placed = new Set<string>();
  let pending = [...steps];
  for (;;) {
    const next = pending.find((s) => s.after.every((a) => placed.has(a) || !names.has(a)));
    if (!next) break;
    order.push(next);
    placed.add(next.name);
    pending = pending.filter((s) => s !== next);
  }
  return [...order, ...pending];
}

/**
 * Every step `name` waits on, directly or through another.
 * @param steps The workflow's steps.
 * @param name The step whose upstream is read.
 */
export function upstreamOf(steps: readonly StepSpec[], name: string) {
  const found = new Set<string>();
  const queue = [name];
  while (queue.length) {
    const at = queue.pop();
    const current = steps.find((s) => s.name === at);
    for (const a of current?.after ?? []) {
      if (!found.has(a)) {
        found.add(a);
        queue.push(a);
      }
    }
  }
  return found;
}

/**
 * The steps a round of `looping`'s loop files again, in the workflow's order: its target, every step between
 * the target and it, and itself. `[]` for a step with no `loop:`.
 * @param steps The workflow's steps, in its order.
 * @param looping The step whose `loop:` sends the work back.
 */
export function loopSpan(steps: readonly StepSpec[], looping: StepSpec) {
  const target = looping.loop;
  if (!target) return [];
  const up = upstreamOf(steps, looping.name);
  return steps
    .filter((s) => s.name === target || s.name === looping.name || (up.has(s.name) && upstreamOf(steps, s.name).has(target)))
    .map((s) => s.name);
}

const loopRefused = (
  step: string,
  key: string,
  message: string,
  reason: 'FieldValueInvalid' | 'FieldValueNotFound' = 'FieldValueInvalid',
) => new WorkflowError([{ reason, field: stepField(step, key), message }]);

/**
 * The ways a loop cannot run as a round: it names no earlier step, or a round could not file its steps again as
 * they were filed the first time.
 *
 * A round works in the workspaces the first one made. A step that inherits its predecessor's gets the target's
 * new commits by being there; one that forked or merged a worktree of its own was cut once, from the first
 * round's branch, and would review work that is not the change. So a loop's steps are a chain. A step in
 * one is a new session each round, so it cannot `resume:` another; a step in two would be re-filed by a round of
 * either; and a target's `output:` may not take the field the run adds to it. A target runs on a harness of ours: each round continues
 * it in the session it kept, and the run keeps none of a remote agent's.
 */
function validateLoops(steps: readonly StepSpec[]) {
  const spans = new Map<string, StepSpec>();
  for (const s of steps) {
    const target = s.loop;
    if (!target) continue;
    const named = `${s.name}: \`loop: ${target}\``;
    if (target === s.name) {
      throw loopRefused(
        s.name,
        'loop',
        `${named} names this step. A loop runs an earlier step again, then every step between it and this one, then this one: name the step this one reviews, which it waits on through \`after\`.`,
      );
    }
    const producer = steps.find((x) => x.name === target);
    if (!producer)
      throw loopRefused(
        s.name,
        'loop',
        `${named} names a step that is not here. Correct the name, or delete the line.`,
        'FieldValueNotFound',
      );
    if (isRemoteHarness(producer.harness)) {
      throw loopRefused(
        s.name,
        'loop',
        `${named}, and ${target} runs on \`harness: ${producer.harness}\`, a remote A2A agent: a loop's target is continued each round in the session it kept, and the run keeps none of a remote agent's. Loop back to a step on a harness of ours, or delete the line.`,
      );
    }
    if (!upstreamOf(steps, s.name).has(target)) {
      throw loopRefused(
        s.name,
        'after',
        `${named}, but ${s.name} does not wait on ${target}, directly or through the steps between — a loop runs again work that finished before this step. Add ${target} to \`after:\`, or name a step ${s.name} waits on.`,
      );
    }
    if (producer.output && Object.hasOwn(producer.output.schema.properties, LOOP_REPLIES)) {
      throw loopRefused(
        target,
        'output',
        `${target}: \`output: ${producer.output.file}\` declares \`${LOOP_REPLIES}\`, and ${s.name} loops back to ${target} (\`loop: ${target}\`), so the run adds \`${LOOP_REPLIES}\` to its closeout: its answer to each finding. Rename the field.`,
      );
    }

    const span = loopSpan(steps, s);
    for (const name of span) {
      const other = spans.get(name);
      if (other) {
        throw loopRefused(
          s.name,
          'loop',
          `${name} is in two loops: ${other.name}'s (\`loop: ${other.loop}\`) and ${s.name}'s (\`loop: ${target}\`). A round of either would file it again under the other. Give it one loop: make one loop's steps end before the other's begin.`,
        );
      }
      spans.set(name, s);
      if (name === target) continue;
      const step = steps.find((x) => x.name === name);
      if (step === undefined) continue;
      if (step.resume) {
        throw loopRefused(
          name,
          'resume',
          `${name}: \`resume: ${step.resume}\`, and ${name} is in ${s.name}'s loop (\`loop: ${target}\`), which files it as a new session each round — so it cannot continue another. Delete the line: only the loop's first step, ${target}, is continued, and the run does that itself.`,
        );
      }
      const [from] = step.after;
      const siblings = steps.filter((x) => from !== undefined && x.after.includes(from)).map((x) => x.name);
      if (step.after.length !== 1 || siblings.length !== 1) {
        const why =
          step.after.length > 1
            ? `it waits on ${step.after.join(' and ')}, so it merges their branches into a worktree of its own`
            : `${siblings.filter((x) => x !== name).join(' and ')} ${siblings.length > 2 ? 'wait' : 'waits'} on ${from} too, so ${name} forks a worktree of its own`;
        throw loopRefused(
          name,
          'after',
          `${named} files ${span.filter((x) => x !== target).join(', then ')} again after ${target} each round, in the workspace ${target} works in, and ${name} does not work there: ${why}, cut once, which would not have the next round's work. A loop's steps are a chain — each waits on the one before it, and nothing else does. Move what runs beside them after ${s.name}.`,
        );
      }
    }
  }
}

/**
 * Why a loop crosses a condition, at the looping step's `loop:`, or `undefined`: a round files its whole span again (`loopSpan`), and a
 * condition in it would be asked again after its followers were filed. So a span holds no condition but its looping step, and no node a
 * route starts but its target.
 */
function loopRouteRefusal(steps: readonly StepSpec[]) {
  for (const looping of steps) {
    for (const name of looping.loop ? loopSpan(steps, looping) : []) {
      const s = steps.find((x) => x.name === name);
      if (name !== looping.name && s?.routes !== undefined) {
        return refusedAt(
          looping.name,
          'loop',
          `${looping.name}: \`loop: ${looping.loop}\` files ${name} again each round, and ${name} is a condition: a round would ask it again after its followers were filed. Loop back to a step after ${name}, or move the condition out of the loop.`,
        );
      }
      if (name !== looping.loop && conditionOf(s ?? { name }, steps) !== undefined) {
        return refusedAt(
          looping.name,
          'loop',
          `${looping.name}: \`loop: ${looping.loop}\` files ${name} again each round, and ${name} is started by a route: only a loop's target may. Loop back to ${name}, or move it out of the loop.`,
        );
      }
    }
  }
  return undefined;
}

/** Why a step's gate cannot ask a yes for files, or undefined where it can: what it is, where it works, or where it stands. */
function gateFilesRefusal(steps: readonly StepSpec[], s: StepSpec) {
  const after = 'Gate a step or a command after the work instead';
  if ((s.kind !== 'step' && s.kind !== 'command') || s.routes !== undefined || s.waitsFor !== undefined)
    return `it is a ${s.routes === undefined ? s.kind : 'condition'}, which has no work on a branch to read. ${after}`;
  if (s.place === 'folder')
    return 'it works in a folder (`place: folder`), and a folder has no branch whose changes can be read. Write `gate: true`';
  const within = steps.find((x) => x.loop !== undefined && loopSpan(steps, x).includes(s.name));
  if (within !== undefined)
    return `it is in ${within.name}'s loop, which files it again each round, so a no there has no loop to go back through. Gate a step after ${within.name}`;
  if (s.kind === 'command' && loopBefore(steps, s.name) === undefined)
    return `it runs a command, which cannot work again, and no loop stands before it to send the work back through. Put it after a step with \`loop:\`, or gate the step that did the work`;
  return undefined;
}

/** Refused: a gate that asks a yes for files on a step that cannot hold one (`gateFilesRefusal`). */
function validateGateFiles(steps: readonly StepSpec[]) {
  for (const s of steps) {
    const refused = s.gateFiles === undefined ? undefined : gateFilesRefusal(steps, s);
    if (refused !== undefined)
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: stepField(s.name, 'gate'),
          message: `${s.name}: \`gate:\` asks a yes for files, and ${refused}.`,
        },
      ]);
  }
}

/** Refused: `triggerRule:` on a step that cannot keep it (`triggerRuleRefused`). */
function validateTriggerRules(steps: readonly StepSpec[]) {
  const looping = new Set(steps.filter((s) => s.loop !== undefined).flatMap((s) => loopSpan(steps, s)));
  for (const s of steps) {
    if (s.triggerRule === undefined) continue;
    const refused = triggerRuleRefused({
      waitsOnSeveral: new Set(s.after).size >= 2,
      resumes: s.resume !== undefined,
      routed: conditionOf(s, steps) !== undefined,
      inLoop: looping.has(s.name),
    });
    if (refused !== null)
      throw new WorkflowError([
        { reason: 'FieldValueInvalid', field: stepField(s.name, 'triggerRule'), message: triggerRuleWords(s.name, refused) },
      ]);
  }
}

/** How a judge's fence is told (`judgeRefusal`): by the fence's own judgement. */
const JUDGE_FENCE: JudgeFence = { writesNothing, fencedItself };

/** Refused: a workflow whose routes do not close (`routeRefusal`), or a loop that crosses a condition (`loopRouteRefusal`). */
const validateRoutes = (steps: readonly StepSpec[]) => refuseRouting(routeRefusal(steps, JUDGE_FENCE) ?? loopRouteRefusal(steps));

/**
 * Could two steps of this workflow ever run at the same time?
 *
 * True when there is more than one starting point, or when any step is followed by more than one.
 * `nemia start` refuses `--no-worktree` on a workflow that fans out: without isolation those steps would
 * share a directory, which is the arrangement the whole worktree design exists to prevent.
 * @param steps The workflow's steps.
 */
export function fansOut(steps: readonly StepSpec[]) {
  const roots = steps.filter((s) => s.after.length === 0);
  if (roots.length > 1) return true;
  return steps.some((s) => steps.filter((x) => x.after.includes(s.name)).length > 1);
}

/**
 * The steps nothing waits on — where a run's work ends up.
 *
 * A run that succeeded is useless if nobody can find what it produced, so this is what `nemia get runs`
 * reports as the result. Usually one step; several when a workflow deliberately ends wide.
 * @param steps The workflow's steps.
 */
export function terminalSteps(steps: readonly StepSpec[]) {
  return steps.filter((s) => !steps.some((other) => other.after.includes(s.name)));
}

/**
 * Why a folder's steps are no step set to run, with the fix, or undefined where they are one.
 *
 * Structural, and about the set alone, so it is pure and can be asked of a folder nobody is starting: a step named `run` (`LINE_NAME`),
 * the name a run's own line of work is cut under, whose cut and the run's would claim one branch; a step named for another step's
 * check (`<name>-check`) or try (`<name>-try<N>`, `<name>-try<N>-check`), whose tasks a run files under those names and would read one as
 * the other; and, where the run's steps work in place (`isolate: false`), a team that says `place: folder`, which has no base branch to
 * work on, one that can run two steps at once (`fansOut`), which would share a directory. And a judge whose fence writes
 * (`judgeRefusal`), with its hire or with none: load left a
 * judge with no agent and no fence of its own to a hire, and a set that has none runs it on its harness's default, which writes.
 *
 * Asked twice, of the same set: of the folder `nemia start` is given, which it refuses (`stepsToStart`), and of the folder a run that has
 * filed nothing takes again on a pass (`stepsNow`), which keeps the set it froze and says so. What is left to `nemia start` alone reads
 * more than the set — the place a skill resolves to, the engine's remote agents, the store's path, a harness's config — and refuses the
 * filing itself where a pass takes it.
 * @param steps The workflow's steps.
 * @param isolate Whether each step works in a worktree of its own; false where the run works in place (`--no-worktree`).
 */
export function stepSetRefusal(steps: readonly StepSpec[], isolate: boolean) {
  if (!isolate && isFolderTeam(steps))
    return (
      `--no-worktree: this workflow's steps say \`place: folder\`, so each works in a folder the run makes, with no git repository — there is no base branch for them to work on in place.\n` +
      `Start it without --no-worktree.`
    );
  if (!isolate && fansOut(steps))
    return (
      'this workflow can run two steps at once, and --no-worktree would put them in the same directory.\n' +
      'Either drop --no-worktree, or make the steps a chain.'
    );
  const line = steps.find((s) => s.name === LINE_NAME);
  if (line)
    return (
      `${LINE_NAME}: a step may not be named \`${LINE_NAME}\`. A run cuts its own line of work — one worktree and one branch per card — ` +
      `under that name (\`worktrees/<run>/${LINE_NAME}\`, on the run's branch of that name), so this step's cut and the run's ` +
      `would claim one branch. Rename ${LINE_NAME}.md.`
    );
  const clash = steps.find((s) => hasChecks(s) && steps.some((other) => other.name === `${s.name}-check`));
  if (clash)
    return `${clash.name}-check: a step may not be named for another step's check. ${clash.name} has a \`check:\`, and the run files it as ${clash.name}-check. Rename ${clash.name}-check.md.`;
  const named = steps.flatMap((s) => stepChecks(s).map((c) => ({ s, task: `${s.name}-check-${c.name}` })));
  const namedClash = named.find(({ task }) => steps.some((other) => other.name === task));
  if (namedClash)
    return `${namedClash.task}: a step may not be named for another step's check. ${namedClash.s.name} has a check of that name, which the run files as ${namedClash.task}. Rename ${namedClash.task}.md.`;
  const tryClash = steps
    .map((s) => ({ s, of: /^(.+)-try\d+(?:-check)?$/.exec(s.name)?.[1] }))
    .find(({ of }) => of && steps.some((other) => other.name === of));
  if (tryClash)
    return `${tryClash.s.name}: a step may not be named for another step's try. The run files ${tryClash.of} tried again as ${tryClash.of}-try2, its check as ${tryClash.of}-try2-check, and on. Rename ${tryClash.s.name}.md.`;
  return steps.map((s) => judgeRefusal(s, JUDGE_FENCE, false)).find((refused) => refused !== undefined)?.message;
}
