/**
 * The machine's room, as a run's step reads it (`run.ts`): why a filed task waits to start (`QueuedFor`, whose first two an upgrade takes
 * too), and what a step's running tasks hold (`StepInUse`).
 */
import { Schema } from 'effect';
import { describedNumber } from './meta.ts';

/** A filed task's wait for the machine's memory: its need, the room left to it and the memory kept from it, each in bytes. */
export const WaitForMemory = Schema.Struct({
  for: Schema.Literal('memory').annotate({ description: "The machine's memory has no room for the task." }),
  needBytes: describedNumber('What the task needs of the memory, in bytes: its request, else its limit.'),
  roomBytes: describedNumber('The room the machine has left to it, in bytes, at least nothing.'),
  keptBytes: Schema.NullOr(Schema.Number).annotate({
    description: "The memory kept free for a person's turn and withheld from this task, in bytes; null where none is withheld.",
  }),
});

/** A filed task's wait for a slot: its pool, at its ceiling. */
export const WaitForSlot = Schema.Struct({
  for: Schema.Literal('slot').annotate({ description: 'Its pool has as many sessions at work as its ceiling allows.' }),
  pool: Schema.String.annotate({ description: 'The pool whose ceiling it waits under.' }),
  ceiling: describedNumber('The sessions the pool may have at work at once (WF_MAX_CONCURRENT).'),
});

/**
 * Why a task filed to start has not, as the engine last judged it: the machine's memory has no room for it (its need, the room left to
 * it and the memory kept for a person's turn, each in bytes), its pool is at its ceiling (the pool and the ceiling), or the server is
 * paused. Served on a step (`RunStepStatus.queuedFor`); an upgrade, which no pause holds, takes the first two (`Upgrade.queuedFor`).
 */
export const QueuedFor = Schema.Union([
  WaitForMemory,
  WaitForSlot,
  Schema.Struct({
    for: Schema.Literal('paused').annotate({ description: 'The server is paused: nothing filed starts until it resumes.' }),
  }),
]).annotate({
  identifier: 'QueuedFor',
  description:
    "Why a task filed to start has not, as the engine last judged it: memory (its need, the room left and what is kept for a person's turn), a slot (the pool at its ceiling), or the server paused.",
});
export type QueuedFor = typeof QueuedFor.Type;

/**
 * What a step's session at work and its checks' running commands hold of the machine, read off each one's own cgroup as the request
 * was answered (`runInUse`, object/in-use.verb.ts): never recorded, so a watch's event carries none.
 */
export const StepInUse = Schema.Struct({
  memoryBytes: Schema.NullOr(Schema.Finite).annotate({
    description: 'The memory the tasks and everything they started hold now, in bytes, file cache left out; null where it was not told.',
  }),
  cpuSeconds: Schema.NullOr(Schema.Finite).annotate({
    description:
      'The CPU time the tasks and everything they started have used so far, in seconds over all cores: the rate is the difference of two reads of the same tasks over the difference of their at; null where it was not told.',
  }),
  at: Schema.String.annotate({ description: 'When it was read, ISO.' }),
  tasks: Schema.mutable(Schema.Array(Schema.String)).annotate({
    description: "The ids of the tasks the figures sum: the step's session (its taskId), each running command of its checks, or both.",
  }),
}).annotate({
  description:
    'What the session of its current try and the running commands of its checks hold of the machine now, memory and CPU, read as the request is answered and never recorded: a watch carries none. Absent where neither is at work, or where it runs without isolation, in no cgroup of its own: nothing is estimated. Its highest once it has ended is filed.memory.',
});
