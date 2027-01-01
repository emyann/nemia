# The orchestrator's model

The orchestrator's model is its entities as Effect Schemas, each context's beside its glossary in a `<context>.model.ts` file: run-core's
in `src/record/record.model.ts` — a run (the aggregate), its steps, their tries and a round asked of a loop — with every
identifier branded by one helper (`src/model/brand.model.ts`), checked on create by its writer's own rule and nominal on read, so no
record already written becomes unreadable. Each aggregate's invariants are checks on its schema, each citing the line of the writer
that upholds it. A relation to another layer is an identifier only: a try names the runtime's `TaskId`, which the diagram draws as a
node known by its id and no block. A model is a declaration: in S1 nothing reads through it, and its doors adopt it slice by slice.
The diagram below is printed by the code (`src/model/diagram.model.ts`, through the printer in `src/model/er.model.ts`), never drawn.

## The seams S1 leaves

- **S2, the Run door.** `readRun` decodes a record through `Run` with `Schema.decodeUnknownEffect`, behind a `Context.Service` with a
  files layer and a memory layer, as the runtime's `Journal` is; a record an invariant refuses is then named, not read.
- **S3, the Card door**, landed: the inbox's cards and the tick's tries behind `CardDoor` (`src/cards/cards.store.ts`), rooted, its
  writes checked by `CardName.OnCreate`, the card's reader and `MissedStart`; one run per card held at the Run door's create by a `wx`
  claim under `<root>/started/`; a card node releases that claim (`release`), and the next start from the card takes it over.
- **S4, the Task and its Journal**, the runtime's: its model is its own (`agent-runtime/src/core/model.ts`), and run-core keeps holding
  `TaskId` by key alone; S4 picks the pattern a task's id is checked by on create.
- **S5, the definitions**, each read and written through a door on the Run door's pattern, its files today's. **S5a**, the Factory door
  (`FactoryDoor`, `src/factory/door/factories.store.ts`): a factory, its level, rules and servers, rooted at the store's root a program is
  given (`rootedDoor`), its wiring judged by `wiring.ts`, whose refusals `contracts/wiring.contract.ts` proves; no file of `src` but the door's calls
  its stores (`src/factory/door/factories.store.test.ts`). **S5b**, the Workflow door (`WorkflowDoor`, `src/workflows/workflows.store.ts`): a workflow
  and its steps (`src/folder/folder.model.ts`), addressed by its folder, `WorkflowDir`, over `folder.store.ts` and `write.store.ts`,
  rooted as S5a's, a write judged against the version it was read at by `workflowVersionRefusal`, which
  `contracts/workflow-version.contract.ts` proves; a run names the folder it started on and the digest of the steps it froze (`Run.stepsFiles`, kept in the
  frozen store and read loosely); no caller is left on the folder's stores (`src/workflows/workflows.store.test.ts` refuses one). **S5d**, the Template door
  (`TemplateDoor`, `src/template/door/templates.store.ts`): a template's folder or archive read, written and packed, rooted as S5a's, each
  tree written checked by `TemplateTreeWrite`; the model's `Template` (`src/template/door/templates.model.ts`) is keyed by its source, and a
  factory's `template` is an `AppliedTemplate`, whose source names it. **S5c**, the Agent and Skill doors (`AgentDoor`,
  `src/agents/agent-door.store.ts`; `SkillDoor`, `src/skills/skill-door.store.ts`): one context read through the same lookup roots, the
  model's `Skill` beside its `Agent`, whose `skills` are `SkillName`s (a skill as its door writes it: its `applies:` line and its
  `rules.json`, which no write of the door sets, are left out), rooted as S5a's, which root a name is read from decided by
  `lookedUp` (`contracts/lookup.contract.ts`) and a write judged against the version it was read at by `definitionVersionRefusal`
  (`contracts/definition-version.contract.ts`); no caller is left on their stores (`src/agents/agent-door.store.test.ts` refuses one). A run's `pinned` revisions, left out of `Run` today, are named there.
- **S6, the subscription and the feed**, landed, each behind a rooted door on the pattern, its files today's. The
  Subscription door (`SubscriptionDoor`, `src/subscription/subscription.store.ts`), by `SubscriptionName`: a subscription put once
  (`wx`, a name taken is `Conflict`) and checked by `Subscription`, its delivery by the model's `Delivery`. The Feed door (`FeedDoor`, `src/feed/feed.store.ts`),
  bounded to its newest lines and none rewritten: each line appended decoded by `FeedLine`, a cursor the id of a row (opaque text outside), the fold's memo its caller's
  (`emitFeed`). No caller is left on the subscriptions' or the feed's module spellings (`src/subscription/subscription.store.test.ts` refuses one); the store measured after them is `tools/store-measure/baselines/s6.json`.
- **AgentOnStep** is `StepAgent` in the agents' model: the agent a step is given, and what the step overrides of it, within what the
  agent offers (`Agent.overridable`).
- **Decision 9**: the place's model names `PlaceKind` (`git` or `folder`, as a step's `place:` says it, and `MountKind` before it), beside
  the runtime's `Mount`; the follow-up intent renames the place to the runtime's mount (place → mount).
- **SQLite**: Effect's `Model.Class` (`effect/schema/Model`, the class `effect/sql`'s repositories read and write) takes these branded
  fields as they are, so a store kept in a database keeps the same ids.

## A factory's Secrets

A `Secret` is a kind the api serves and the keyspace does not hold: its values are files, `secrets/<factory>/<name>` under the store's
root, 0600 in folders of 0700, which `src/secret/secret.store.ts` alone reads and writes, behind `SecretDoor`, so encryption or a
keychain can take its place. A value is written and never read back: a read is built of the keys, their times, and what names them.

- **`secretUsers` is the one list of what names a key** (`src/secret/users.verb.ts`): the read, a removal's answer and the wait of a step
  all ask it, and `awaitedUses` (`contracts/secret-awaited.contract.ts`) which of them have no value.
- **What names a key**: a local server's `env`, a remote one's `headers`, a step's, a command node's, each check's and a program's, and one command asked by a person
  or by a program, which names only keys its own current definition names (`nemia exec --secret`, `contracts/exec-refusal.contract.ts`). One reader of the reference (`src/secret/reference.ts`), one judge of a variable (`variableRefusal`,
  `contracts/step-variable.contract.ts`). A step is not given its checks' variables, nor a check its step's.
- **Only a workflow of the factory's tree, of the store or of Nemia's own may name one** (`namesSecrets`): a repository's branch could write
  any other, and hand itself a value nobody agreed to. A start of one is refused, saying how to move it, and `secretUsers` leaves it out.
- **A Secret, or an `env:`, is the only road of a factory's value into a run**: no process a run starts inherits the daemon's environment but
  an allow list of it (`inheritedEnv`, the runtime's) and the names the machine's owner lets through (`NEMIA_PASS_ENV`, `namesPassed`).
- **What names a key with no value is not filed** (`src/tick/servers-ready.verb.ts`, `src/tick/secrets-ready.verb.ts`): no try is spent, and
  its note and its row say the key and the command. A write publishes `/secrets/<factory>`, which wakes the open runs; the controller's backstop meets a write of another
  process. A program waits the same way (`src/program/awaits.verb.ts`, `contracts/programs-kept.contract.ts`): it is not filed, and is `Waiting`
  with the key and the command. One that settled while a key was missing is filed again, once, when the key is set. A value replaced
  reaches it only when a person starts it again (`src/program/restart.verb.ts`).
- **A template, an upgrade or an add-on says each Secret a program newly names**, and a role that sets Secrets, which only a person
  accepts (`src/factory/upgrade/sets-secrets.ts`, `person-asked.ts`).
- **A task names, never holds**: its `secretEnv`, or its server's, carries `secret/<factory>/<name>/<key>` for each variable, and the engine asks `sessionSecrets` at
  each spawn and each take-up. A Secret removed between the filing and the spawn ends that attempt as `unstartable`, and the wait holds
  the next.
- **What is recorded says `***` for a value given** (*Secret mask*, the runtime's glossary; `agent-runtime/README.md`, *What a secret's value is
  masked in*), and a session given a key exports no input of its tools (`undetailed`, `sessionSecrets`), its token alone keeping none back.
  The whole path is held by `test/secret-leak.boundary.test.ts`. Not masked: a value under 8 characters, one encoded, split or reformatted,
  a file a step writes, and a value replaced or removed since: a transcript served later says it, and a session that goes on after it can
  repeat it, which is then recorded as it stands. It is revoked where it was issued.
- **A session sets none, whatever its roles** (`contracts/session-barred.contract.ts`), asked first in the one judgement of a call.
  A program with a role that updates `secrets/keys` sets one, under its own token, and each key keeps who set it (`setBy`).
- **It goes with its factory's name**: a removal takes the Secrets after the record, and a filing clears what a killed removal left.

## The diagram

<!-- diagram:orchestrator-model:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/model/diagram.model.ts').then((m) => console.log(m.orchestratorModelDiagram()))" -->
```mermaid
erDiagram
  RepositoryRun {
    RunId id FK
    string workspace
    string brief
    WorkflowDir workflowDir FK
    string stepsFiles "optional"
    object settings "optional"
    list after FK "optional"
    list context FK "optional"
    list handedThrough "optional"
    list inputs "optional"
    list cards "optional"
    string workflowFiles "optional"
    string carriedFiles "optional"
    object stepFolders "optional"
    string dependencyFiles "optional"
    object agentFiles "optional"
    string frozenHome "optional"
    string homeFiles "optional"
    object worked "optional"
    object from "optional"
    object startedBy "optional"
    object scheduled "optional"
    list gates FK "optional"
    list approvedFirst FK "optional"
    object models "optional"
    FactoryName factory FK "optional"
    list mounts "optional"
    list volumes "optional"
    object harnessSettings "optional"
    number costLine "optional"
    list skillsOff "optional"
    object skillsGiven "optional"
    object tips "optional"
    string cancelledAt "optional"
    object labels "optional"
    object saidBefore "optional"
    list duties "optional"
    string slotHeldAt "optional"
    object setup "optional"
    object installs "optional"
    list gatesTimed "optional"
    list deniedCounted "optional"
    list settlesCounted "optional"
    boolean runTimed "optional"
    list approvals "optional"
    list acceptances "optional"
    object pruned "optional"
    object letGo "optional"
    object hold "optional"
    object unheld "optional"
    list lifted "optional"
    object released "optional"
    object assignee "optional"
    object unassigned "optional"
    object pause "optional"
    list pinned "optional"
    string createdAt
    unknown place "optional"
    string repo
    string baseRef
    string branch
    boolean isolate
    object placeSkill "optional"
  }
  FolderRun {
    RunId id FK
    string workspace
    string brief
    WorkflowDir workflowDir FK
    string stepsFiles "optional"
    object settings "optional"
    list after FK "optional"
    list context FK "optional"
    list handedThrough "optional"
    list inputs "optional"
    list cards "optional"
    string workflowFiles "optional"
    string carriedFiles "optional"
    object stepFolders "optional"
    string dependencyFiles "optional"
    object agentFiles "optional"
    string frozenHome "optional"
    string homeFiles "optional"
    object worked "optional"
    object from "optional"
    object startedBy "optional"
    object scheduled "optional"
    list gates FK "optional"
    list approvedFirst FK "optional"
    object models "optional"
    FactoryName factory FK "optional"
    list mounts "optional"
    list volumes "optional"
    object harnessSettings "optional"
    number costLine "optional"
    list skillsOff "optional"
    object skillsGiven "optional"
    object tips "optional"
    string cancelledAt "optional"
    object labels "optional"
    object saidBefore "optional"
    list duties "optional"
    string slotHeldAt "optional"
    object setup "optional"
    object installs "optional"
    list gatesTimed "optional"
    list deniedCounted "optional"
    list settlesCounted "optional"
    boolean runTimed "optional"
    list approvals "optional"
    list acceptances "optional"
    object pruned "optional"
    object letGo "optional"
    object hold "optional"
    object unheld "optional"
    list lifted "optional"
    object released "optional"
    object assignee "optional"
    object unassigned "optional"
    object pause "optional"
    list pinned "optional"
    string createdAt
    object place
    unknown repo "optional"
    unknown baseRef "optional"
    unknown branch "optional"
    unknown isolate "optional"
    unknown placeSkill "optional"
  }
  Step {
    TaskId taskId FK
    object conditions "optional"
    object earlierConditions "optional"
    object route "optional"
    unknown sent "optional"
    list without FK "optional"
    object join "optional"
    object refused "optional"
    list pinned "optional"
    string workspace "optional"
    string branch "optional"
    object check "optional"
    TaskId handedOff FK "optional"
    object handOffRefused "optional"
    object filesRead "optional"
    object asksRead "optional"
    object rulesHeld "optional"
    object gateFiles "optional"
    object gateFilesUnread "optional"
    list filesAccepted "optional"
    list filesAnswered "optional"
    string closeoutHash "optional"
    list declared "optional"
    object pictures "optional"
  }
  Try {
    TaskId taskId FK
    object check "optional"
    TryCause cause
    string model "optional"
    enum paused "optional"
    enum retried "optional"
    string recheckedAt "optional"
    number budget "optional"
    object sentBack "optional"
    object setAside "optional"
  }
  Round {
    StepName step FK
    number round
    number budget "optional"
    string at
    object merge "optional"
  }
  Workflow {
    WorkflowDir dir PK
    WorkflowName name PK
  }
  WorkflowNode {
    StepName name PK
    list after FK
    StepName loop PK "optional"
    unknown gate "optional"
    string check "optional"
  }
  Inbox {
    object tries
  }
  Card {
    CardName name PK
    string file
    string workflow "optional"
    string repo "optional"
    string queued "optional"
    StepName gate FK "optional"
    object model "optional"
    FactoryName factory FK "optional"
    list from FK "optional"
    list after FK "optional"
    object labels "optional"
    string body
  }
  Factory {
    FactoryName name PK
    list workflows FK
    object hires FK
    object schedules
    unknown instruction "optional"
    enum revisions "optional"
    object settings "optional"
    string tree "optional"
    object harnessSettings "optional"
    object costLines "optional"
    object workflowRepos "optional"
    object triggers "optional"
    object labelValues "optional"
    list requiredLabels "optional"
    object programs "optional"
    object radius "optional"
    string firstWorkflow "optional"
    number generation "optional"
  }
  AppliedTemplate {
    TemplateSource source FK
    string version
    object from "optional"
    list addOns "optional"
  }
  Hire {
    FactoryName factory FK
    WorkflowName workflow FK
    StepName step FK
    AgentName agent FK
  }
  Volume {
    string path
    boolean readOnly
    string name "optional"
    string origin "optional"
    boolean claudeMd "optional"
    boolean skills "optional"
    list dependencySkills "optional"
  }
  Template {
    TemplateSource source PK
    string name
    string version
    object settings
    object hires FK
    list workflows FK
    string digest "optional"
  }
  Agent {
    AgentName name PK
    string role "optional"
    string description "optional"
    list skills FK "optional"
    enum harnessPrompt "optional"
    list mcp "optional"
    list overridable "optional"
    object keys
    string body
    string customInstructions "optional"
  }
  Skill {
    SkillName name PK
    string title "optional"
    string description
    list tags "optional"
    list examples "optional"
    boolean preload
    string body
  }
  StepAgent {
    WorkflowName workflow FK
    StepName step FK
    AgentName agent FK
    list overrides "optional"
  }
  Subscription {
    SubscriptionName name PK
    TaskId task FK
    list selectors
    number digestEvery
    string from
    object scope "optional"
  }
  Delivery {
    SubscriptionName name FK
    object of
    string cursor
    object since "optional"
  }
  RunLine {
    string at
    RunId run FK
    StepName step FK "optional"
    string word
    string note "optional"
    string apiVersion "optional"
    object involved "optional"
    object labels "optional"
    string reason "optional"
    string type "optional"
    string waits "optional"
    string source "optional"
    string message "optional"
    string call "optional"
    string lifecycle "optional"
    list blockers "optional"
    number questions "optional"
    number toDo "optional"
    object request "optional"
    TryNumber try FK "optional"
  }
  DaemonLine {
    string at
    number daemon
    enum word
    string note "optional"
    string apiVersion "optional"
    object involved "optional"
    object labels "optional"
    string reason "optional"
    string type "optional"
    string waits "optional"
    string source "optional"
    string message "optional"
    string call "optional"
    string lifecycle "optional"
    list blockers "optional"
    number questions "optional"
    number toDo "optional"
    object request "optional"
  }
  StoreLine {
    string at
    string store
    string word
    string note "optional"
    string by "optional"
    string why "optional"
    string apiVersion "optional"
    object involved "optional"
    object labels "optional"
    string reason "optional"
    string type "optional"
    string waits "optional"
    string source "optional"
    string message "optional"
    string call "optional"
    string lifecycle "optional"
    list blockers "optional"
    number questions "optional"
    number toDo "optional"
    object request "optional"
  }
  FactoryLine {
    string at
    string factory
    string word
    string note "optional"
    string apiVersion "optional"
    object involved "optional"
    object labels "optional"
    string reason "optional"
    string type "optional"
    string waits "optional"
    string source "optional"
    string message "optional"
    string call "optional"
    string lifecycle "optional"
    list blockers "optional"
    number questions "optional"
    number toDo "optional"
    object request "optional"
  }
  ProposalLine {
    string at
    string proposal
    string word
    string note "optional"
    string apiVersion "optional"
    object involved "optional"
    object labels "optional"
    string reason "optional"
    string type "optional"
    string waits "optional"
    string source "optional"
    string message "optional"
    string call "optional"
    string lifecycle "optional"
    list blockers "optional"
    number questions "optional"
    number toDo "optional"
    object request "optional"
  }
  Run ||--o{ RepositoryRun : id
  Workflow ||--o{ RepositoryRun : workflowDir
  Run ||--o{ RepositoryRun : after
  Run ||--o{ RepositoryRun : context
  WorkflowNode ||--o{ RepositoryRun : gates
  WorkflowNode ||--o{ RepositoryRun : approvedFirst
  Factory ||--o{ RepositoryRun : factory
  RepositoryRun ||--o| Actor : cancelledBy
  RepositoryRun ||--o{ Step : steps
  Run ||--o{ FolderRun : id
  Workflow ||--o{ FolderRun : workflowDir
  Run ||--o{ FolderRun : after
  Run ||--o{ FolderRun : context
  WorkflowNode ||--o{ FolderRun : gates
  WorkflowNode ||--o{ FolderRun : approvedFirst
  Factory ||--o{ FolderRun : factory
  FolderRun ||--o| Actor : cancelledBy
  FolderRun ||--o{ Step : steps
  TaskId ||--o{ Step : taskId
  WorkflowNode ||--o{ Step : without
  Step ||--o{ Try : tries
  TaskId ||--o{ Step : handedOff
  TaskId ||--o{ Try : taskId
  WorkflowNode ||--o{ Round : step
  Workflow ||--o{ WorkflowNode : steps
  WorkflowNode ||--o{ WorkflowNode : after
  Inbox ||--o{ Card : cards
  WorkflowNode ||--o{ Card : gate
  Factory ||--o{ Card : factory
  Run ||--o{ Card : from
  Card ||--o{ Card : after
  Factory ||--o{ Volume : volumes
  Workflow ||--o{ Factory : workflows
  Agent ||--o{ Factory : hires
  Factory ||--o| AppliedTemplate : template
  Template ||--o{ AppliedTemplate : source
  Factory ||--o{ Hire : factory
  Workflow ||--o{ Hire : workflow
  WorkflowNode ||--o{ Hire : step
  Agent ||--o{ Hire : agent
  Agent ||--o{ Template : hires
  Workflow ||--o{ Template : workflows
  Skill ||--o{ Agent : skills
  Workflow ||--o{ StepAgent : workflow
  WorkflowNode ||--o{ StepAgent : step
  Agent ||--o{ StepAgent : agent
  TaskId ||--o{ Subscription : task
  Subscription ||--o{ Delivery : name
  Delivery ||--o{ RunLine : digest
  Delivery ||--o{ DaemonLine : digest
  Delivery ||--o{ StoreLine : digest
  Delivery ||--o{ FactoryLine : digest
  Delivery ||--o{ ProposalLine : digest
  Run ||--o{ RunLine : run
  WorkflowNode ||--o{ RunLine : step
  Try ||--o{ RunLine : try
  RunLine ||--o| Actor : actor
  StoreLine ||--o| Actor : actor
  ProposalLine ||--o| Actor : actor
```
<!-- diagram:orchestrator-model:end -->

## A workflow's own machine

A workflow is a machine of its own: its steps are the states, and `after`, a condition's routes, a loop and the ways a run ends are
its moves. The graph every client draws (`graphOf`, `src/summary/graph.ts`) carries a `route` edge from a condition to each node that
runs on one of its routes (its `routes:`), in place of the `after` edge between them. An `after` or a `route` edge
into a node that reads one field of a closeout, by its `forEach:` or its table's `from:`, says that field (`field`), and on a run whose
maker signed off, how many items the list of a `forEach` node holds (`count`). The graph carries, on every workflow,
each node with its kind: `step`, `condition` (with the routes that end the run), `workflow` (with the workflow it starts a run of, and
`forEach` where it starts one for each part), `card`, `command` or `wait`.
Gates are a property of a node, not an edge. Below is the tests' `triage` workflow (`test/fixtures/team/triage`), printed by
`routedDiagram`; `src/summary/graph.test.ts` holds the data it is drawn from equal to that folder. On `web`, `build-backend` is skipped
and `notes` runs after `build-web` alone; on `docs`, every node after `triage` is skipped and the run ends there, and succeeds.

<!-- diagram:workflow:begin — generated, from the repository's root: node -e "import('./packages/agent-orchestrator/src/summary/graph.ts').then((m) => console.log(m.routedDiagram()))" -->
```mermaid
stateDiagram-v2
  [*] --> plan
  state "plan" as plan
  state "triage (condition)" as triage
  state "build-backend" as build_backend
  state "build-web" as build_web
  state "handoff (workflow dev)" as handoff
  state "notes" as notes
  plan --> triage
  triage --> build_backend: backend
  triage --> build_web: web
  triage --> handoff: web
  build_web --> notes
  build_backend --> notes
  triage --> [*]: docs (ends)
  handoff --> [*]: sent
  notes --> [*]
```
<!-- diagram:workflow:end -->
