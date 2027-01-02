/**
 * The Run's group of the `Api` (`RunsGroup`): the run object, listed across namespaces and in one — as a `RunList`, or as a `Table` asked
 * for — read in its namespace and across all by its name, what is read beside it (its lines, what it concludes, its record, a file of its
 * repository at its base), and its named actions in its namespace alone, each body a Schema that decodes. Served by the api's runs
 * handlers (`apps/api/src/objects/runs.ts`).
 */
import { Schema } from 'effect';
import { PRODUCT_FATES } from './words-deletion.ts';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import { BadRequest, Conflict, Forbidden, Invalid, listQuery, NotFound, ReadFailed, Unjudged, WriteFailed } from './api-errors.ts';
import { PartialAnswer } from './partial.ts';
import { servedAs, ServedFile } from './served-file.ts';
import { Table } from './table.ts';
import { RunRecordRead } from './run-reads.ts';
import { LabelEdit, Labelled } from './labels.ts';
import { Run, RunList } from './run.ts';
import { RunResend, RunResent } from './card.ts';
import { RunDecision } from './decide.ts';
import {
  RunAsked,
  RunCancelled,
  RunConditionWrite,
  RunConditionWritten,
  ExecStreamEvent,
  RunDutyWrite,
  RunDutyWritten,
  RunExec,
  RunAssign,
  RunAssigned,
  RunHeld,
  RunReleased,
  RunHold,
  RunPrune,
  RunPruned,
  RunRefresh,
  RunRefreshed,
  RunRemoved,
  RunRetry,
  RunRoute,
  RunRouted,
  RunSaid,
  RunSay,
  RunStart,
  RunStarted,
} from './run-actions.ts';
import { RunApprove, RunApproved } from './run-approve.ts';

/**
 * The query of a list of runs: a list's (`listQuery`), and `fieldSelector`, the runs in one state, in Kubernetes' spelling:
 * `status.state=<state>` (or `==`), or `status.state!=<state>`, a state of `RUN_STATES`; or the finished runs of one outcome,
 * `status.outcome=<outcome>` (or `==`), or every other run, `status.outcome!=<outcome>`, an outcome of `RUN_OUTCOMES`; or the runs that
 * owe a duty, `status.owes=<duty>` (or `==`), or every other, `status.owes!=<duty>`; one term. Kept as its text, so a
 * wrong one is refused in the package's words, a 422. A list asked by it carries the frame's parts (`RunStatus`, `RunListMeta`).
 */
const runListQuery = {
  ...listQuery,
  fieldSelector: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The runs in one state or outcome, or that owe one duty, as one term: status.state=<state> or status.state!=<state>, a state being waiting, inFlight, onParts or finished; status.outcome=<outcome> or status.outcome!=<outcome>; or the runs that owe a duty a program answers, status.owes=<duty> or status.owes!=<duty>.',
    }),
  ),
};

/** What a list of runs answers: the `RunList`, or, asked with `TABLE_ACCEPT`, the `Table` of its page. */
const runListed = Schema.Union([RunList, Table]);

/** A run, by its name. */
const nameParams = {
  name: Schema.String.annotate({ description: "The run's name, found among the runs the store lists in any namespace." }),
};

/** A namespace, for a list in it. */
const namespaceParams = {
  namespace: Schema.String.annotate({ description: "The namespace, a run's factory (default for one that names none)." }),
};

/** The query of a read of one run: `keys`, the keys of the run to answer alone (`keysPicked`), as a `PartialAnswer`. */
const runKeysQuery = {
  keys: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The keys of the run to answer alone, comma-separated, each a dotted path from its root, a list read through to each item: status.phase, status.steps.check. Each step answers its name beside them. The whole run where not given.',
    }),
  ),
};

/** What a read of one run answers: the part asked by its keys, or the run whole. */
const runRead = [PartialAnswer, Run] as const;

/** What a run's reads refuse with: none by that name, a query the package refuses, a run not judged. */
const runReadErrors = [NotFound, Invalid, Unjudged];

/**
 * What a run's named actions refuse with: a body or a name read wrong, none there, a state that forbids it, its check, and a failure
 * under it.
 */
const runActionErrors = [BadRequest, NotFound, Conflict, Invalid, WriteFailed];

/**
 * The query of a run's removal, each asked where it is `true`, as a decision's `diffs` is: `whole`, a run of a workflow removed as `nemia
 * rm` removes it — its worktrees removed through git, what one held uncommitted committed first, its branches kept — where left out a try
 * alone is removed (a run started from an agent's page, any other refused); `deleteBranches`, its branches merged into its base deleted
 * too; `forceUnmerged` beside it, the others too, with their work; and `products`, what becomes of the files its steps produced.
 */
const removeQuery = {
  whole: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'true to remove a run of a workflow as nemia delete runs does, its worktrees removed through git and its branches kept; left out, only a try is removed.',
    }),
  ),
  deleteBranches: Schema.optionalKey(Schema.String.annotate({ description: 'true to delete its branches merged into its base too.' })),
  forceUnmerged: Schema.optionalKey(
    Schema.String.annotate({ description: 'true, beside deleteBranches, to delete the unmerged ones too, with their work.' }),
  ),
  products: Schema.optionalKey(
    Schema.Literals(PRODUCT_FATES).annotate({
      description:
        'What becomes of the files its steps produced: delete, they go with the run; keep, they stay where they are, listed as files whose run is gone. delete where left out.',
    }),
  ),
};

/** A run, by its namespace and its name. */
const runParams = { ...namespaceParams, name: Schema.String.annotate({ description: "The run's name." }) };

/** A step of a run, by the run's namespace and name and the step's. */
const runStepParams = { ...runParams, step: Schema.String.annotate({ description: "The step's name." }) };

/** A condition of a step, by its name. */
const runConditionParams = {
  ...runStepParams,
  condition: Schema.String.annotate({
    description: "The condition's name, one a check of the step waits on in its condition:, or the name of a thing to do the step asks.",
  }),
};

/** A duty of a run, by the condition that answers it. */
const runDutyParams = {
  ...runParams,
  condition: Schema.String.annotate({ description: "The duty's name: the condition a program's duties: in its program.yaml names." }),
};

/** An action's answer, taken and not yet done: a 202. */
const takenLater = <S extends Schema.Top>(answer: S) => answer.pipe(Schema.annotate({ httpApiStatus: 202 }));

/**
 * The run object, listed across namespaces (`/api/runs`) and in one, read in one and across all by its name (`/api/runs/:name`), what is
 * read beside it; and its named actions, each in its namespace alone: started, removed — a try alone, a run started
 * from an agent's page, any other being `nemia delete runs`'s — refreshed, pruned, its labels edited, held and its hold
 * lifted, and a step of it
 * tried again, approved, routed — a condition's route given by hand — and said words to. A run's namespace is its factory, `default`
 * for one that names none: a run addressed under another is `NotFound`. A start in `default` is placed in the factory whose repository
 * holds the folder `?repo=` names; with none it is refused, naming `?factory=`.
 */
export class RunsGroup extends HttpApiGroup.make('runs').add(
  HttpApiEndpoint.get('listAll', '/api/runs', { query: runListQuery, success: runListed, error: runReadErrors }).annotate(
    OpenApi.Description,
    'Lists the runs of every namespace, a page at a time, each judged into its run object; ?labelSelector= and ?fieldSelector= keep those that match. Answers a RunList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/runs', {
    params: namespaceParams,
    query: runListQuery,
    success: runListed,
    error: runReadErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the runs of one namespace (a factory, default for runs that name none), a page at a time, each judged into its run object; ?labelSelector= and ?fieldSelector= keep those that match. Answers a RunList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/runs/:name', {
    params: runParams,
    query: runKeysQuery,
    success: runRead,
    error: runReadErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one run by its name in its namespace, judged into the run object, with its wall time and where it went as the runs list serves them. Answers the Run, or the keys of it ?keys= names alone as a PartialAnswer; a run in another namespace is NotFound, and one whose tasks do not all read is Unjudged.',
  ),
  HttpApiEndpoint.post('create', '/api/namespaces/:namespace/runs', {
    params: namespaceParams,
    query: {
      repo: Schema.optionalKey(
        Schema.String.annotate({
          description: 'The folder whose repository holds the factory that places the run, for a start in default.',
        }),
      ),
    },
    payload: RunStart,
    success: RunStarted.pipe(Schema.annotate({ httpApiStatus: 201 })),
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    "Starts a run of a workflow in the namespace's factory, from the RunStart body; in default, the factory whose repository holds the folder ?repo= names places it. Answers RunStarted with a 201, the new run's address in Location.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/runs/:name', {
    params: runParams,
    query: removeQuery,
    success: RunRemoved,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a try, a run started from an agent's page; with whole=true, any run as a whole: its worktrees removed through git, its branches kept unless deleteBranches asks. The files its steps produced, its inputs, check logs and transcripts go with it, the produced files kept where products=keep asks; a transcript in a person's own harness folder is never touched. Answers RunRemoved: what the engine forgot of it, what became of its worktrees, branches and files, and each transcript left and where.",
  ),
  HttpApiEndpoint.post('refresh', '/api/namespaces/:namespace/runs/:name/refresh', {
    params: runParams,
    payload: RunRefresh,
    success: takenLater(RunRefreshed),
    error: [...runActionErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Brings the run onto its workflow's newest revision, or merges its base into its branch, as the RunRefresh body asks. Answers RunRefreshed with a 202: the drift it found, or the merge it asked of the looping step.",
  ),
  HttpApiEndpoint.post('prune', '/api/namespaces/:namespace/runs/:name/prune', {
    params: runParams,
    payload: RunPrune,
    success: RunPruned,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    'Lets go of what a run no longer needs: its lines, its worktrees and its files, keeping what cannot go yet with why; with preview, lists what it would free and removes nothing. Answers RunPruned.',
  ),
  HttpApiEndpoint.post('labels', '/api/namespaces/:namespace/runs/:name/labels', {
    params: runParams,
    payload: LabelEdit,
    success: Labelled,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    "Edits the run's labels: sets and removes the keys the LabelEdit body names. Answers Labelled, the labels the run holds after it.",
  ),
  HttpApiEndpoint.post('hold', '/api/namespaces/:namespace/runs/:name/hold', {
    params: runParams,
    payload: RunHold,
    success: RunHeld,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    'Puts a hold on the run, until the runs the body names succeed or, naming none, until a person lifts it, recording who put it. Answers RunHeld.',
  ),
  HttpApiEndpoint.delete('unhold', '/api/namespaces/:namespace/runs/:name/hold', {
    params: runParams,
    success: RunHeld,
    error: runActionErrors,
  }).annotate(OpenApi.Description, "Lifts the run's hold now, recording who lifted it. Answers RunHeld, lifted."),
  HttpApiEndpoint.post('release', '/api/namespaces/:namespace/runs/:name/release', {
    params: runParams,
    success: RunReleased,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    'Lets go every run that waits on this one (--after, a hold --until, a card after:) as if it had succeeded, for a run that will not on its own, recording who did. Written once, never taken back. Answers RunReleased.',
  ),
  HttpApiEndpoint.post('assign', '/api/namespaces/:namespace/runs/:name/assignee', {
    params: runParams,
    payload: RunAssign,
    success: RunAssigned,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    'Puts the run in the hand the body names, or the caller’s: what it asks of a person is theirs to answer until given back, the run is over, or an ask waits past their time. Answers RunAssigned.',
  ),
  HttpApiEndpoint.delete('unassign', '/api/namespaces/:namespace/runs/:name/assignee', {
    params: runParams,
    success: RunAssigned,
    error: runActionErrors,
  }).annotate(OpenApi.Description, 'Gives the run back now, recording who gave it back. Answers RunAssigned, ended.'),
  HttpApiEndpoint.post('cancel', '/api/namespaces/:namespace/runs/:name/cancel', {
    params: runParams,
    success: RunCancelled,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    'Calls the run off: asks every task it has in flight to stop, and files nothing more of it. Answers RunCancelled, the plan it followed, a run already over included.',
  ),
  HttpApiEndpoint.post('resend', '/api/namespaces/:namespace/runs/:name/resend', {
    params: runParams,
    payload: RunResend,
    success: RunResent.pipe(Schema.annotate({ httpApiStatus: 201 })),
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    "Sends a run with no card behind it on: files its brief and labels as a card of its own, <run>-resent, handed the run, queued on the workflow the body names or, naming none, left for its factory's card triggers; then cancels the run when it waits on a person. Answers RunResent with a 201; a run started from a card, sent on already, or still at work is refused.",
  ),
  HttpApiEndpoint.post('retry', '/api/namespaces/:namespace/runs/:name/steps/:step/retry', {
    params: runStepParams,
    payload: RunRetry,
    success: takenLater(RunAsked),
    error: [...runActionErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Asks for another try or round of the step, written as a file the next pass acts on. Of a step waiting at a gate that lists files, past a loop, it declines each with the message and sends the loop's work back. An answer may say in decided whose decision it was, the caller's statement and no proof. Answers RunAsked with a 202: the ask's file and what it asked for.",
  ),
  HttpApiEndpoint.post('approve', '/api/namespaces/:namespace/runs/:name/steps/:step/approve', {
    params: runStepParams,
    payload: RunApprove,
    success: takenLater(RunApproved),
    error: [...runActionErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    'Approves the step at its gate, recording who gave the approval, and refused to a caller who does not hold the role the gate names, where it names one; with off, takes the approval back. At a gate that lists files, files answers each by name: any decline approves nothing and sends the work back. It may say in decided whose decision it was, a statement by who calls and no proof. Answers RunApproved with a 202: the approval written, its file and what follows it, or where the work was sent back to.',
  ),
  HttpApiEndpoint.post('route', '/api/namespaces/:namespace/runs/:name/steps/:step/route', {
    params: runStepParams,
    payload: RunRoute,
    success: RunRouted,
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    "Gives a condition step's route by hand, for its try that stands. Answers RunRouted: the condition, its try, the route and its file; the next pass files the steps whose when: names the route.",
  ),
  HttpApiEndpoint.put('condition', '/api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition', {
    params: runConditionParams,
    payload: RunConditionWrite,
    success: RunConditionWritten,
    error: [...runActionErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Writes a condition a check of the step waits on, for the try the step is on: True lets the step go on, False refuses it as a failed check is, Unknown leaves it waiting. Named as a thing to do the step asks around its gate, True says it is done and any other status that it is not, and only a person writes it. Refused to the step's own session (403), for a condition the step does not wait on (422) and for another try (409). Answers RunConditionWritten: the condition as it stands.",
  ),
  HttpApiEndpoint.put('duty', '/api/namespaces/:namespace/runs/:name/conditions/:condition', {
    params: runDutyParams,
    payload: RunDutyWrite,
    success: RunDutyWritten,
    error: [...runActionErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Answers a duty a program holds in the run's setup or teardown, for the asking it is on: True says it is done, False that it failed and Unknown that it is under way. Taken from the program that declares the duty now and from a person, whose True skips it; refused to anyone else (403), for a duty the run has not (422), and before it is asked or for another asking (409). Answers RunDutyWritten: the duty as it stands.",
  ),
  HttpApiEndpoint.post('exec', '/api/namespaces/:namespace/runs/:name/exec', {
    params: runParams,
    payload: RunExec,
    success: HttpApiSchema.StreamSse({ events: ExecStreamEvent }),
    error: [...runActionErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    "Runs one shell line in a folder of the run, as its checks run: walled, writing that folder alone, with the network and no sign-in. Taken from a person and from a program of the run's factory whose role allows it; refused to anyone else (403), for a folder that is not the run's (422), and while another is at work in the folder or the store is paused (409). It waits for the machine's room ahead of every session that has not started; given a time to start in, a line still waiting past it is taken back and ends NotAdmitted, with what it waited for. Answers server-sent events, each an ExecStreamEvent: what the line prints as it comes, then how it ended. Closing the connection stops it.",
  ),
  HttpApiEndpoint.post('say', '/api/namespaces/:namespace/runs/:name/steps/:step/say', {
    params: runStepParams,
    payload: RunSay,
    success: takenLater(RunSaid),
    error: runActionErrors,
  }).annotate(
    OpenApi.Description,
    "Says words to the step's session, from the caller and who the body says they are from; words for a step whose session has not begun are kept for it, and answered as kept. Answers RunSaid with a 202: when they were taken, by which attempt, and what follows them.",
  ),
  HttpApiEndpoint.get('show', '/api/runs/:name', {
    params: nameParams,
    query: runKeysQuery,
    success: runRead,
    error: runReadErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one run by its name in any namespace, judged into the run object, with its wall time and where it went as the runs list serves them. Answers the Run, or the keys of it ?keys= names alone as a PartialAnswer; one whose tasks do not all read is Unjudged.',
  ),
  HttpApiEndpoint.get('record', '/api/runs/:name/record', {
    params: nameParams,
    query: {
      include: Schema.optionalKey(
        Schema.String.annotate({
          description:
            'The parts the read answers, comma-separated: record, lines, concluded, timeline, changed; record where none is named.',
        }),
      ),
    },
    success: RunRecordRead,
    error: [BadRequest, NotFound, Invalid, Unjudged],
  }).annotate(
    OpenApi.Description,
    "Reads a run's record as the store keeps it, its brief cut short and its frozen steps named by their digest (record); the lines kept beside the run object, its decide and refresh lines, each step's, the card it came from and its workflow's page address (lines); and what a run started now with this run as context would be handed, whether it has succeeded and its ## From run section (concluded); and where its time went, each round of its loops, the run in total, its wait for a run slot and each step's tries on the clock, worked out when asked (timeline; one whose tasks do not all read is Unjudged); and what it changed, before it is merged and after: for each branch of its result the files changed, the lines added and removed, its groups, its commit and the commit it is measured from, and each picture it changed with the addresses it is read at before and after, read from its repository when asked (changed; one whose steps do not read is Unjudged). The parts named by include, record where none is. Answers RunRecordRead.",
  ),
  HttpApiEndpoint.get('baseFile', '/api/runs/:name/base/files/:file', {
    params: {
      ...nameParams,
      file: Schema.String.annotate({
        description:
          "The file's path from the repository's root, encoded whole as one segment of the request's path, its `/` as `%2F` (`docs%2Fbar.png`). One that climbs out (`..`) or is absolute is refused, and a link is never followed.",
      }),
    },
    query: servedAs,
    success: ServedFile,
    error: [BadRequest, NotFound, Invalid, ReadFailed],
  }).annotate(
    OpenApi.Description,
    "Reads one file of the run's repository as it was at the run's recorded base, whatever the run changed since: the bytes as they were committed, with the headers that serve a repository's file safely, or a small picture of it where as asks one (thumbnail or preview). The base is the run's own and no request names another; it moves when a later base is merged into the run, so the browser that keeps the answer asks again each time. NotFound, its cause naming which, where the run works in folders and has no base, where its base can no longer be read, and where the base has no file at the path (nothing, a directory or a link); Invalid for a file past 64 MiB; ReadFailed where the repository was not heard in time, to be asked again.",
  ),
  HttpApiEndpoint.get('changedFile', '/api/runs/:name/changed/files/:file', {
    params: {
      ...nameParams,
      file: Schema.String.annotate({
        description:
          "The picture's path from the repository's root, encoded whole as one segment of the request's path, its `/` as `%2F` (`docs%2Fbar.png`). One that climbs out (`..`) or is absolute is refused, and a link is never followed.",
      }),
    },
    query: {
      ...servedAs,
      at: Schema.String.annotate({
        description:
          'The commit the picture is read at: the one its branch is measured from, or the one the branch is at, as the addresses of the record name them.',
      }),
    },
    success: ServedFile,
    error: [BadRequest, NotFound, Invalid, ReadFailed],
  }).annotate(
    OpenApi.Description,
    "Reads one picture a branch of the run's result changed, before or after: the bytes as they were committed at the commit named, with the headers that serve a repository's file safely, or a small picture of it where as asks one (thumbnail or preview). Only a picture the record's changed part lists is served, and only at the two commits its branch lies between; what a commit holds never changes, so the browser keeps the answer for a day. NotFound, its cause naming which, where the run works in folders, where none of its branches can be read, where none changed that picture, where the commit is neither of the two, where it can no longer be read, and where it has no file at the path; Invalid for a file past 64 MiB; ReadFailed where the repository was not heard in time, to be asked again.",
  ),
  HttpApiEndpoint.get('decision', '/api/runs/:runId/decision', {
    params: { runId: Schema.String.annotate({ description: "The run's id." }) },
    query: {
      sensitive: Schema.optionalKey(
        Schema.String.annotate({
          description:
            'Comma-separated globs whose changed files the decision shows in full (nemia decide --sensitive); none is where it is not given.',
        }),
      ),
      diffs: Schema.optionalKey(
        Schema.String.annotate({
          description:
            "Comma-separated paths whose diffs it answers whole, * for every one; every other file's lines are left out, its path and counts kept. Not given, no diff is answered whole.",
        }),
      ),
    },
    success: RunDecision,
    error: [NotFound, Unjudged],
  }).annotate(
    OpenApi.Description,
    'Reads what there is to decide of the run: what it changed, its checks, its reviews, its cost and the questions waiting on you, or why there is nothing yet (waiting, holding, running). Answers RunDecision, the files ?sensitive= names shown in full and the diffs ?diffs= names whole.',
  ),
) {}
