# @nemia/sdk

Write a Nemia program as one file of plain async functions. A function answers a condition a step waits on, does a duty of a run's setup
or teardown, or reacts to an event of the factory. You write no loop, no reconnect and no count of tries, and you import whatever else you
need.

## A program that listens

```ts teller.ts
import { program } from '@nemia/sdk';

const teller = program({
  name: 'teller',
  description: 'Posts each failed run to a channel.',
  settings: { webhook: 'string' },
});

teller.on('RunFailed', { workflow: 'build' }, async ({ event, factory, settings }) => {
  const sent = await fetch(settings.webhook, {
    method: 'POST',
    body: JSON.stringify({ text: `${event.run} failed in ${factory}` }),
  });
  if (!sent.ok) throw new Error(`the channel answered ${sent.status}`);
});

export default teller;
```

## A program that does two duties

```ts preview.ts
import { program } from '@nemia/sdk';
import { dropDatabase, makeDatabase } from './databases.ts';

const preview = program({
  name: 'preview',
  description: 'Makes a database for each run, and drops it after.',
  settings: { region: 'string' },
});

preview.duty('database-ready', { phase: 'setup' }, async ({ run, settings }) => {
  const at = await makeDatabase(run.metadata.name, settings.region);
  return { status: 'True', message: `ready at ${at}` };
});

preview.duty('database-gone', { phase: 'teardown' }, async ({ run }) => {
  await dropDatabase(run.metadata.name);
  return { status: 'True' };
});

export default preview;
```

## A condition

```ts
gate.condition('quota', { states: ['Free', 'Full'] }, async ({ run, step, was, settings }) => {
  const left = await roomLeft(settings.region);
  return left > 0 ? { status: 'True', reason: 'Free' } : { status: 'Unknown', reason: 'Full', message: 'no room yet', again: 60 };
});
```

- `True` lets the step go on. `False` refuses it. `Unknown` leaves it waiting, and you are asked again.
- `states` are the codes the answer may give as its `reason`, and your editor refuses any other. Leave it out to give any code, or none.
- A condition's answer may also say what it is about (`subject`, `link`), and with a `False` who mends it (`unblock`) and how (`remedies`).
- Once a condition is `True` or `False` it is not asked again for that try of the step. With `revisit: true` beside `states`, you are
  asked again every 30 seconds while that try stands, and another answer replaces the first: use it where what you judged can change.
- Return nothing to write nothing. You are asked again.

## Build it

```bash
npm install @nemia/sdk
npx nemia-sdk build teller.ts --to ./my-add-on
```

`--to` names the folder of a template or an add-on, the one that holds its `nemia.yaml`. The build writes two files there:

- `carried/teller.mjs`, your program and all it imports, in one file;
- `programs/teller/program.yaml`, what Nemia reads of it: the conditions it writes, the events it listens to, its duties, its settings
  and its variables.

Commit both. A factory takes a template as files and installs nothing. Declare each setting in the `nemia.yaml`, as for any program. In
your CI, run the same line with `--check`: it writes nothing and fails where either file is not what your code makes.

The build runs your file to read what it declares, so do no work at its top level: put it in a hook.

## What a hook is handed

| Field | In | What it is |
| --- | --- | --- |
| `factory` | every hook | the factory's name |
| `settings` | every hook | the settings you named, typed, and read for this call |
| `stateDirectory` | every hook | a folder of the program's own for this factory, kept across a restart and an upgrade |
| `log` | every hook | prints a line of the program's log |
| `nemia` | every hook | calls of Nemia, below |
| `signal` | every hook | aborted when the program is stopped, with 5 seconds to end, or no longer serves the factory |
| `event` | `on` | `id`, `name`, `at`, `run`, `message` and `labels`, with `workflow`, `step` and `try` where the event has them |
| `run` | `condition`, `duty` | the run as it stands |
| `step` | `condition` | the step that waits |
| `try` | `condition`, `duty` | the try of the step, or the asking of the duty |
| `was` | `condition`, `duty` | what is written already |

A setting's new value is seen by the next call, not by one already at work. Unless the program is
[shared](#share-it-between-factories), Nemia also starts it again when one of the factory's settings changes, so expect a hook at work to
be stopped, and called again.

`nemia` has four calls. Each needs a [role](#give-it-a-role) that allows it.

- `nemia.run(name)` reads a run.
- `nemia.step(run, step)` reads the last try of a step, with what it signed off with.
- `nemia.exec(run, command, { workdir, timeoutSeconds, startTimeoutSeconds, memoryRequest, env })` runs a shell line in a folder of the run,
  inside the wall. Run a branch's own code only this way. It answers `reason`, `exitCode`, `stdout` and `stderr`; only `Exited` says
  anything of the work. `NotAdmitted` means it did not start within `startTimeoutSeconds`, and `message` says what it waited for.
  `env` hands the line keys the program's own `env` names, and no other.
- `nemia.request(method, path, body)` makes any other call of the api.

A refused call throws a `NemiaError`, with the `code` and the `reason` the api gave.

## Give it a Secret

Name a key of one of the factory's Secrets in `env`, and read its value in your hooks:

```ts
const issues = program({
  name: 'issues',
  description: 'Opens an issue for each failed run.',
  env: { TRACKER_TOKEN: { valueFrom: { secretKeyRef: { name: 'tracker', key: 'token' } } } },
});

issues.on('RunFailed', async ({ event }) => openIssue(event, process.env.TRACKER_TOKEN));
```

The program starts once every key it names has a value, and its status says which one it waits for. A new value reaches it when it starts
again: `nemia programs restart <factory> <program>`. The build runs your file without the values, so read them in a hook. A shared program
can't name a Secret.

## What you can count on

**Runs side by side.** Hooks of different runs run at the same time, so a slow one holds up no other run. Answers about one run are asked
one at a time, and so are its events. An event and an answer about the same run may overlap.

**Conditions and duties follow the run as it stands.** A missed or repeated message changes nothing. An `Unknown`, or a duty answered
`False`, is asked again after 30 seconds, or after `again` seconds. If the step was tried again while you worked, your answer is refused
and skipped, and you are asked about the new try. Where your hook throws, nothing is written, the program's log says so, and you are asked
again after 5 seconds, then less and less often, up to every 5 minutes.

**Each event is handed over once.** The program keeps its place across a restart. The one exception is an event that was not finished
when the program stopped: a hook was at work on it, or waiting for its next try. That event is handed over again, with the same `id`, to every
hook that listens to it, even one that had already returned. Make the work safe to do twice, or keep the `id`.

**A hook that throws on an event is tried 4 times**: after 1 second, 10 seconds, then a minute. Then the log says it was dropped. The events
behind it are not held. The events of one run come in their order, but one that waits for its next try lets those behind it go first.

**No old event is replayed.** A new program starts from now. If its place is lost, or too old to resume from, it starts from now too, and the
log says which span was skipped.

## Share it between factories

Each factory runs its own copy of a program. Say `shared: true`, and one process serves every factory that has the same program:

```ts
const teller = program({ name: 'teller', description: 'Posts each failed run to a channel.', shared: true });
```

Your hooks don't change. Each call is for one factory: its settings, its `stateDirectory`, its `log` and its access. A factory joins or
leaves while the program runs, and a slow or failing hook of one holds up no other.

- **Same** means the same `program.yaml` and the same carried files. A factory whose files differ runs its own until they match again.
- Keep nothing in a variable that one factory's call sets and another's reads. Key it by `factory`, or write it in `stateDirectory`.
- Print with `log`. A line you print another way, as with `console.log`, shows in the log of every factory.
- A crash of the process stops it for all of them, until Nemia starts it again.
- When the program leaves a factory, `signal` is aborted and its calls there are refused.

## Give it a role

A factory in `refuse` mode refuses a call no role allows. Ship a role with your program and bind it, as
[Write a program](https://nemia.run/docs/write-a-program/#give-it-access) shows. The package itself reads:

- the factory, for its settings: `get` on `factories`;
- for conditions and duties: `get`, `list` and `watch` on `runs`, and `update` on `runs/conditions`;
- for events: `get`, `list` and `watch` on `events`.

`nemia.step` needs `get` on `runs/steps`, and `nemia.exec` needs `create` on `runs/exec`.

## Read its log

```bash
nemia programs log <factory> <program>
```

## Versions

The package has Nemia's own version. Version x.y.z works with Nemia x.y.z and with every later release of the same major version.

Within a major version, nothing the package exports is renamed or removed, and nothing changes its meaning. A new version may add to it. A
bundle you built keeps the version it was built with: to take a newer one, install it and build again.

It runs on Node 22 or later, and so does your bundle.
