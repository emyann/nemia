/**
 * A run started: of a workflow, by the Run's `create` (`POST /api/namespaces/<namespace>/runs`, objects/runs.ts, `runStart`), its body
 * `objects`' `RunStart`, decoded by its endpoint; or of an inbox card, by the Card's `start` (objects/cards.ts, `cardStart`), the same
 * handler's `startFromInbox`, `nemia start <inbox>/<name>.md`'s: the same record, with `from` on it, and the card kept, listed as started.
 * Each is `nemia start`'s entry of the package's command table (`START`), called by type: it writes the run's record and files nothing —
 * `nemia tick` or `nemia up` files the first step, as it does for a run started at the command line.
 *
 * The workflow a body names is found among the folders a start finds one in (`folderOf`, workflows/workflows.ts), in the factory the
 * request is served in: never a path sent.
 */
import path from 'node:path';
import {
  cardRepoRefusal,
  cardStartCall,
  filedNames,
  goneUploadFixes,
  noFactoryFixes,
  noWorkflowFixes,
  START_CALL,
  Invalid as Refused,
  START,
  sentInputRefusal,
  sentInputsRemoved,
  sentInputsWritten,
  FileDoor,
  startedFacts,
  startFactory,
  wiredRepoFor,
  type StartInput,
} from 'agent-orchestrator';
import { Effect } from 'effect';
import { type CardStart, Conflict, Invalid, NotFound, type RunStart, type StatusCause } from 'objects';
import { declaredAs, type Refusal } from '../objects/refused.ts';
import type { Served } from '../layer.ts';
import { repoNeeded } from '../factory/place.ts';
import { folderOf } from '../workflows/workflows.ts';

/** What a start's own refusals are answered as, by their reason: no such workflow, one in each source, no brief. */
const START_REFUSALS = [NotFound, Conflict, Invalid] as const;

/** Why a start with no card and no brief is not one (422). */
const NO_BRIEF = `A run needs a brief: what to do, as \`nemia start <brief>\` takes it. Write it in \`brief\` — the run's steps are told it, under "What was asked for".`;

/**
 * Why the card `card` is not started in the default factory, naming no factory and asked with none.
 */
const noFactoryRefusal = (card: string) =>
  `${card}: this card names no factory, and the default factory reads no repository to start it on. Nothing was started.`;

/** What a start of a run from a brief starts: a workflow's folder, with a brief. */
export type Asked = {
  dir: string;
  brief: string;
  after: string[] | undefined;
  context: string[] | undefined;
  cards: string[] | undefined;
  label: string[] | undefined;
};

/** What a start of a brief and of a card both take beside: each step's model, as `<step>=<model>`, the gates, and no worktree. */
const extrasOf = (body: Pick<RunStart, 'models' | 'gates' | 'noWorktree'>) => ({
  ...(body.models !== undefined ? { models: Object.entries(body.models).map(([step, model]) => `${step}=${model}`) } : {}),
  ...(body.gates !== undefined ? { gates: [...body.gates] } : {}),
  ...(body.noWorktree === true ? { noWorktree: true } : {}),
});

/**
 * The inputs a start's body sends, as the package hands them: each named by its file's own name, a file uploaded first (`file`, its id)
 * found in the factory's files of `namespace` (the File door's `read`) and handed by its path, its name the one it was uploaded with
 * where the body gives none. Refused (422), before anything is written, for each id no file of `namespace` is kept under: one
 * `FieldValueNotFound` cause for each, at `payload.inputs.<i>.file`, which the board reads to upload each again.
 */
async function sentOf(s: Served, namespace: string, inputs: NonNullable<RunStart['inputs']>, card: string | undefined) {
  const held = await s.inRequest(
    Effect.flatMap(FileDoor, (door) =>
      Effect.forEach(inputs, ({ file }) => (file === undefined ? Effect.succeed(undefined) : door.files.read(namespace, file))),
    ),
  );
  const lost = inputs.flatMap(({ name, file }, i) =>
    file !== undefined && held[i] === undefined ? [{ i, name: name ?? file, file }] : [],
  );
  if (lost.length > 0)
    throw declaredAs(START_REFUSALS, {
      reason: 'Invalid',
      message: `${lost.map(({ name, file }) => `the input ${name} names the file ${file}`).join(', and ')}, and ${namespace} keeps no file by that id: a file is kept a day from its upload, in the namespace it was uploaded to. Nothing was started.`,
      details: {
        causes: lost.map(({ i }) => ({ reason: 'FieldValueNotFound', field: `payload.inputs.${i}.file` }) satisfies StatusCause),
        remedies: goneUploadFixes(card === undefined ? START_CALL : cardStartCall(card)),
      },
    });
  return inputs.map(({ name, text, base64 }, i) => {
    const kept = held[i];
    return {
      name: name ?? kept?.file.name ?? '',
      ...(kept !== undefined ? { from: kept.path } : {}),
      ...(text !== undefined ? { text } : {}),
      ...(base64 !== undefined ? { base64 } : {}),
    };
  });
}

/**
 * `start` handed the files `inputs` names (`sentOf`), written where it reads them (`sentInputsWritten`) and removed once it has: refused
 * (422) naming `--input` where one cannot be handed (`sentInputRefusal`), before anything is written.
 */
async function withInputs<A>(
  s: Served,
  namespace: string,
  { inputs, card }: { readonly inputs: RunStart['inputs']; readonly card?: string },
  start: (files: string[] | undefined) => Promise<A>,
) {
  if (inputs === undefined || !inputs.length) return start(undefined);
  const sent = await sentOf(s, namespace, inputs, card);
  const refused = sentInputRefusal(sent);
  if (refused !== null) throw declaredAs(START_REFUSALS, { reason: 'Invalid', message: refused });
  const here = sentInputsWritten(sent);
  try {
    return await start(here.files);
  } finally {
    sentInputsRemoved(here.dir);
  }
}

/** What a start answers beside the run's id, off what `START` answered: what `nemia start` prints of it, as data (`startedFacts`). */
const startedOf = (started: Awaited<ReturnType<typeof runStarted>>) => ({
  id: started.id,
  ...(started.card !== undefined ? { card: started.card } : {}),
  ...(started.queueLeft !== undefined ? { queueLeft: started.queueLeft } : {}),
  ...(started.ignoredRepo !== undefined ? { ignoredRepo: started.ignoredRepo } : {}),
  ...(started.waitedOn !== undefined ? { waitedOn: [...started.waitedOn] } : {}),
  ...(started.paused !== undefined ? { paused: started.paused } : {}),
  ...(started.succeeded !== undefined ? { succeeded: [...started.succeeded] } : {}),
  ...(started.hints !== undefined ? { hints: [...started.hints] } : {}),
  ...(started.notMounted !== undefined ? { notMounted: [...started.notMounted] } : {}),
  ...(started.notVolumes !== undefined ? { notVolumes: [...started.notVolumes] } : {}),
  ...(started.repoFoundFactory !== undefined ? { repoFoundFactory: started.repoFoundFactory } : {}),
  run: startedFacts(started),
});

/** `START`'s handler on `given`, in the request `s` serves. */
const runStarted = (s: Served, given: StartInput) => s.inRequest(START.handler(given));

/** The lists a body hands the run, copied: what `startRun` judges, in its words. */
const handedOf = (body: {
  after?: readonly string[];
  context?: readonly string[];
  cards?: readonly string[];
  label?: readonly string[];
}) => ({
  after: body.after && [...body.after],
  context: body.context && [...body.context],
  cards: body.cards && [...body.cards],
  label: body.label && [...body.label],
});

/**
 * What a start starts off its decoded body, or why it does not: the workflow it names (404, 409), and the brief (422) — the api's
 * own, since `startRun` takes any string and `nemia start` prints its help for none. The body's shape (400) is its endpoint's.
 *
 * `after`, `context`, `cards` and `label` are only shaped by the body: whether this run may wait on each run, be handed each run or card,
 * or take each label is `startRun`'s to say (`afterRefusal`, `contextRefusal`, `cardsRefusal`, `parseLabelEdits`), in its words.
 */
function startOf(body: RunStart, repo: string | undefined, home: string, tree?: string) {
  const folder = folderOf(body.workflow, body.from, repo, home, tree);
  if ('reason' in folder) return folder satisfies Asked | Refusal as Asked | Refusal;
  if (body.brief === undefined || !body.brief.trim())
    return {
      reason: 'Invalid',
      message: NO_BRIEF,
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.brief' }] },
    } satisfies Asked | Refusal as Asked | Refusal;
  return { dir: folder.dir, brief: body.brief.trim(), ...handedOf(body) } satisfies Asked | Refusal as Asked | Refusal;
}

/**
 * The card `card` started as `nemia start <card> --factory <namespace>` starts it: what the Card's `start` verb runs (src/objects), the
 * request placed in its namespace's factory. On the workflow `body` names, by its name, or, where it names none, the card's own
 * `workflow:`, each found as `nemia start` finds it (`startFromInbox`), on the repository the factory's wiring names for it: never one the
 * request names, a `?repo=` being refused (`cardRepoRefusal`, `Invalid`), and `from` read and ignored. In the factory `factory`: the
 * card's namespace's, or, for a card in `default`, which names none, the request's `?factory=`. With none either way it is refused,
 * `Invalid`, before the package is called (`noFactoryRefusal`): the default factory
 * reads no repository to start it on. `instead` is the brief given in place of the card's body, which may be left out, for the body as it
 * is; a blank one is the package's to refuse, as `nemia start <card> --brief ""` is. Answered with the run's id, what `nemia start`
 * prints of it, and the card's name — the card kept in the inbox, listed as started — and the card's `repo:` the run did not look at, as
 * `ignoredRepo`, as `nemia start` prints it. Its models, gates, no worktree and the files handed to its steps are the body's.
 * @param s The request's services, its caller and the place it is answered in.
 * @param card The card's name.
 * @param body The start's body, as the endpoint decodes it: its workflow, brief, inputs and the rest.
 * @param factory The factory to start it in, the card's namespace's or the request's; undefined where neither names one.
 * @param namespace The namespace the request names, whose files an input names by id.
 */
export async function cardStart(s: Served, card: string, body: CardStart, factory: string | undefined, namespace: string) {
  if (s.repoNamed)
    throw new Refused({
      message: cardRepoRefusal(card),
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.repo' }] },
    });
  if (factory === undefined)
    throw new Refused({
      message: noFactoryRefusal(card),
      details: {
        causes: [{ reason: 'FieldValueRequired', field: 'query.factory' }],
        remedies: noFactoryFixes(cardStartCall(card), await s.inRequest(filedNames())),
      },
    });
  const handed = handedOf(body);
  const given: StartInput = {
    card,
    factory,
    workflows: body.workflow,
    instead: body.brief,
    after: handed.after,
    context: handed.context,
    cards: handed.cards,
    label: handed.label,
    ...extrasOf(body),
  };
  const started = await withInputs(s, namespace, { inputs: body.inputs, card }, (inputs) =>
    runStarted(s, { ...given, ...(inputs ? { inputs } : {}) }),
  );
  return { ...startedOf(started), card: started.card ?? card };
}

/**
 * A start's own refusal as it is thrown: one that found no workflow of the name given has those `offered` to pick from.
 * @param refusal Why it does not start.
 * @param offered The workflows its factory offers; undefined for none.
 */
const refusedStart = (refusal: Refusal, offered: readonly string[] | undefined) =>
  declaredAs(START_REFUSALS, {
    ...refusal,
    ...(refusal.reason === 'NotFound' ? { details: { ...refusal.details, remedies: noWorkflowFixes(START_CALL, offered) } } : {}),
  });

/** The start asked, or its own refusal thrown (`refusedStart`). */
const startable = (asked: Asked | Refusal, offered: readonly string[] | undefined) => {
  if ('reason' in asked) throw refusedStart(asked, offered);
  return asked;
};

/**
 * The factory a start in `default` runs in, found from `repo` (`startFactory`): the one whose repository holds it. Where none or two
 * do, the start's own refusal (`first`) where it has one, said before the factory's, else the factory's.
 */
async function foundFactory(s: Served, repo: string, first: Asked | Refusal) {
  try {
    return await s.inRequest(startFactory(undefined, repo, s.config.defaultFactoryStarts));
  } catch (err) {
    if ('reason' in first) throw refusedStart(first, undefined);
    throw err;
  }
}

/** The `?repo=` that only found the factory, where its wiring placed the run on another (`wired`): what the start says of it. */
const foundFactoryBy = (s: Served, wired: string | undefined) =>
  wired !== undefined && s.repoNamed && s.repo !== undefined && s.repo !== wired ? { repoFoundFactory: s.repo } : {};

/**
 * The repository a start in the request's factory is named: the one its wiring gives, none where the factory works on none (a start of a
 * run of folders), else the one the request names (`repoNeeded`).
 * @param s The request's services.
 * @param wiredNow The factory's wired repository, being read: undefined for no factory, null for a factory with no repository.
 */
async function repoOfStart(s: Served, wiredNow: Promise<string | null | undefined> | undefined) {
  const wired = wiredNow === undefined ? undefined : await wiredNow;
  const named = wired ?? undefined;
  return { named, repo: wired === null ? undefined : (named ?? repoNeeded(s)) };
}

/**
 * A run started in the request's namespace off its decoded body, as `nemia start <brief> --workflows <folder> --repo <repo> --after
 * <runId> --from <runId>` starts one: what the Run's `create` runs (objects/runs.ts), the request placed in the namespace's factory and on
 * its `?repo=` (`placedIn`). Through the entry's handler (`START`); refused as `startOf` says, by its status (`START_REFUSALS`). Its
 * answer is the run's id, and what `nemia start` prints of it (`startedOf`). Its models, gates, no worktree and the files handed to its
 * steps are the body's (`extrasOf`, `withInputs`).
 *
 * A refusal of the package's is thrown, and answered by its kind, word for word: `nemia start`'s refusal is an `Invalid`, 422 — a folder
 * that does not read as a workflow, a step named for another's check or try, a `.worktreeinclude` it cannot use, or a run this one cannot
 * wait on (`afterRefusal`). A failure that is not a refusal is a 500, git's on a repository it cannot branch from among them — no git
 * checkout, no commit — which the queue tries again on its next pass. In a factory (the namespace of one), the run is started in it
 * (`startRun`'s `factory`), which refuses a workflow it has not attached, a step its hires leave unfilled and a repository outside it, each
 * an `Invalid`. In a factory named or found, the run works on the repository its wiring names for the workflow (`wiredRepoFor`),
 * `?repo=` having only found the factory, which the answer says where it names another (`repoFoundFactory`); one it names none for
 * is refused, `Invalid`, naming the attach. Every run is started in a factory: a start in `default`, which names none and reads no
 * repository, runs in the one factory whose repository holds `?repo=`, on that repository (`foundFactory`, as `nemia start` finds it),
 * its workflow found in that factory's tree where it is made from a template, and is refused, `Invalid`, where none or two do, naming
 * the namespace to start it in; with no `?repo=` it is refused as `repoNeeded` refuses it, naming `?factory=`, never started on the
 * api's own repository.
 * @param s The request's services, its caller and the place it is answered in.
 * @param body The start's body, as the endpoint decodes it.
 * @param namespace The namespace the request names, whose files an input names by id.
 */
export async function runStart(s: Served, body: RunStart, namespace: string) {
  const { home, factory } = s;
  const wiredIn = (name: string) => s.inRequest(wiredRepoFor(name, path.basename(body.workflow)));
  const { named, repo } = await repoOfStart(s, factory === undefined ? undefined : wiredIn(factory.name));
  const first = startOf(body, repo, home, factory?.tree);
  if ('reason' in first && factory !== undefined) throw refusedStart(first, factory.workflows);
  const found = factory ? { factory, repo } : await foundFactory(s, repo ?? repoNeeded(s), first);
  const wired = named ?? (found.factory === undefined ? undefined : await wiredIn(found.factory.name)) ?? undefined;
  const at = wired ?? found.repo ?? repo;
  const again = at === repo && found.factory?.tree === factory?.tree ? first : startOf(body, at, home, found.factory?.tree);
  const asked = startable(again, found.factory?.workflows);
  const given: StartInput = {
    brief: asked.brief,
    ...(at === undefined ? {} : { repo: at }),
    workflows: asked.dir,
    after: asked.after,
    context: asked.context,
    cards: asked.cards,
    label: asked.label,
    factory: found.factory?.name,
    ...foundFactoryBy(s, wired),
    ...extrasOf(body),
  };
  return startedOf(
    await withInputs(s, namespace, { inputs: body.inputs }, (inputs) => runStarted(s, { ...given, ...(inputs ? { inputs } : {}) })),
  );
}
