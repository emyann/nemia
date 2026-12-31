# The runtime's model

The runtime's words as Effect Schemas, at its door beside its glossary (`src/core/model.ts`, exported as `RuntimeModel` from
`src/index.ts`): a task and its attempts, the session each runs, the entries of its journal, the arguments it gives its harness and
the folders it may reach. Each id comes in two forms, from one helper (`src/core/brand.ts`): checked on create (`TaskId.create`,
`TaskId.OnCreate`) and nominal on read (`TaskId.OnRead`), and every stored field holds the read form, so a journal written before a
check still reads. A task's id is what its journal file can be named (`taskIdRefusal`), which every id in use is. The task is the
aggregate, and its invariant is that its attempts number from 1 with no gap, as `decide` starts each at `attempts.length + 1`. A
journal entry carries the journal's own schema of an event (`StoredEventSchema`, `src/core/event-schema.ts`), not a copy, and the
model's mount is held to the harness's `Mount` by `src/core/model.test.ts`. A relation to another layer is an id alone: the
orchestrator holds a `TaskId` by its key, with no import.

The Task door (`Journal`, `src/core/engine/journal.ts`) holds the model's ids and invariant at every store: it takes and gives a
`TaskId`, branded nominally where it reads (`TaskId.read`), so a journal written under any id still reads; and before any store is
written it refuses, by `appendRefusal` (`src/core/engine/append-refusal.ts`), a filing under an id `taskIdRefusal` refuses, a second
filing of a task, an entry to a task never filed, and a start that is not `attempts.length + 1`. What it reads it still decodes through
the journal's own schema (`event-schema.ts`); nothing is reshaped by the model. Two seams are left. A store
kept in SQLite takes the branded schemas as its `Model.Class` fields. Where a session runs is the runtime's backend, not a field of
the task (`backends.md`).

<!-- diagram:runtime-model:begin — generated, from the repository's root: node -e "import('./packages/agent-runtime/src/core/model.ts').then((m) => console.log(m.runtimeModelDiagram()))" -->
```mermaid
erDiagram
  Task {
    TaskId taskId PK
    string filedAt "optional"
    number priority "optional"
    string brief
    string cwd
    string harness "optional"
    number deadlineSeconds "optional"
    SessionId resumeFrom FK "optional"
    object closeoutSchema "optional"
    list said
    enum holdOpen "optional"
    Always restartPolicy "optional"
    enum network "optional"
    object labels "optional"
    string traceparent "optional"
    object resources "optional"
    boolean queued "optional"
    number admitted "optional"
    unknown waits "optional"
    list inputs
    boolean closed
    boolean stopRequested
    Outcome settled
    string recordsLetGoAt "optional"
  }
  Attempt {
    AttemptNumber n
    string startedAt
    object startedMono "optional"
    string spawnedAt
    object spawnedMono "optional"
    Outcome ended
    string endedAt
    object endedMono "optional"
    EndReason reason
    SessionId nativeId FK
    SessionId resumeFrom FK "optional"
    string nudge "optional"
    object resources "optional"
    unknown closeout "optional"
    boolean closedOut "optional"
    unsigned former "optional"
    object usage
    number exitCode
    string terminationMessage "optional"
    object memory "optional"
    list denials "optional"
    list skills "optional"
    list files "optional"
    string ranOn "optional"
    string ranIn "optional"
    string image "optional"
    string harnessVersion "optional"
    string limit "optional"
    object parked "optional"
    number turn "optional"
    string error "optional"
    string gapSince "optional"
    object gapMono "optional"
    list processes "optional"
    string heldSince "optional"
    object heldMono "optional"
    string releasedAt "optional"
    object releasedMono "optional"
  }
  Session {
    SessionId nativeId PK
  }
  JournalEntry {
    TaskId taskId FK
    Event event
  }
  HarnessArgs {
    string model "optional"
    string permissionMode "optional"
    unknown worktree "optional"
    list tools "optional"
    list disallowedTools "optional"
    list allowedTools "optional"
    string effort "optional"
    object mcp "optional"
    string harnessFolder "optional"
    number contextTokens "optional"
    number budgetUsd "optional"
    object claude "optional"
    object codex "optional"
    list command "optional"
    object env "optional"
    object secretEnv "optional"
    number niceness "optional"
    string terminationMessagePath "optional"
    object callAdmission "optional"
    boolean mayAsk "optional"
    unknown enabledSkills "optional"
    list pictures "optional"
    boolean remoteControl "optional"
    boolean background "optional"
    list projectMcp "optional"
    string projectMcpFrom "optional"
    list checkoutMcp "optional"
  }
  Mount {
    string path
    boolean readOnly
    enum ruled "optional"
    enum backendOnly "optional"
    string from "optional"
  }
  Session ||--o{ Task : resumeFrom
  Task ||--o| HarnessArgs : config
  Task ||--o{ Attempt : attempts
  Session ||--o{ Attempt : nativeId
  Session ||--o{ Attempt : resumeFrom
  Task ||--o{ JournalEntry : taskId
  HarnessArgs ||--o{ Mount : mounts
```
<!-- diagram:runtime-model:end -->
