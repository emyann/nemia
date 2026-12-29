/**
 * An agent of yours tried on a short brief, judged before anything is written, in this order: the place (`yoursOnlyRefusal`), the brief,
 * the agent's file, what the try could not run (`untriedOf`), a skill only the repository has (`repoSkillsRefusal`), and a try of it still
 * moving; then its folder written (`tryFolder`) and a run of it started with no repository (`startRun`) — a tick files it. The command line
 * and the api's route both run it, through the table's `agents run`.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { EngineService, tried } from '../runtime-client.ts';
import { runsKept } from '../runs/runs.store.ts';
import { tryOf } from '../summary/reads.verb.ts';
import { judgedNow } from '../summary/summary.verb.ts';
import { startRun } from '../start/start.verb.ts';
import { serversHeldBy } from '../workflows/named-servers.verb.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { StoreRoot } from '../config/root.store.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { skillNamesIn } from '../agents/read.store.ts';
import { definitionRevisionsNow } from '../definition-index/definition-index.store.ts';
import { digestOf } from '../revisions/revisions.ts';
import { workflowNameReason } from '../folder/folder.ts';
import { agentRead, agentSkillsFound } from '../roster/roster.store.ts';
import type { AgentReading } from '../roster/roster.ts';
import type { SkillsFound } from '../agents/agents.ts';
import { repoSkillsRefusal, untriedOf, yourAgentsDir } from './try.ts';
import { tryFolder } from './try.store.ts';
import { yourSkillsDir, yoursOnlyRefusal } from '../yours/yours.ts';

/**
 * What a try is asked: who asks (the command), the agent's place and name, the brief, the repository a skill may be in (none from the
 * command line) and the store.
 */
export type TryAsked = { who: string; from: string; name: string; brief: string; repo: string; home: string };

/**
 * The skills the agent `reading` gives that only the repository `repo` has, each its name and folder, found where `found` says a start
 * finds them. None when no repository is named.
 */
function repoOnlySkills(reading: AgentReading, repo: string, found: SkillsFound) {
  if (!repo) return [];
  const theirs = [path.join(path.resolve(repo), '.claude', 'skills'), path.join(path.resolve(repo), 'workflows', 'skills')];
  return skillNamesIn(reading.source).flatMap((name) => {
    const dir = found.at.get(name);
    return typeof dir === 'string' && theirs.includes(path.dirname(path.resolve(dir))) ? [{ name, dir }] : [];
  });
}

/**
 * The agent to try, read now through the Agent door, or the refusal of the brief, of an agent there is not, or of one that does not read
 * or cannot be tried.
 */
const triedAgent = Effect.fnUntraced(function* ({ who, from, name, brief, repo, home }: TryAsked) {
  const where = yoursOnlyRefusal(who, 'agents', from, name, repo, home);
  if (where)
    return yield* Effect.fail(
      new Invalid({ message: where, details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueInvalid', field: 'name' }] } }),
    );
  if (!brief.trim()) {
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueRequired', field: 'payload.brief' }] },
        message: `The brief is empty, and a try asks the agent to do something. Write what it should do — a sentence is enough.`,
      }),
    );
  }
  const dir = yourAgentsDir(home);
  const reading = yield* agentRead('user', dir, name, { repo, home, revisions: yield* definitionRevisionsNow() });
  if (!reading) {
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueNotFound' }] },
        message: `Yours has no agent named '${name}' (${path.join(dir, `${name}.md`)}). nemia agents lists the agents there are.`,
      }),
    );
  }
  if (reading.error)
    return yield* Effect.fail(
      new Invalid({
        message: `${name} cannot be tried while its file does not read: ${reading.error}`,
        details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueInvalid' }] },
      }),
    );
  const served = yield* Effect.orElseSucceed(serversHeldBy(DEFAULT_NAMESPACE), () => []);
  const untried = untriedOf({ ...reading, from: 'user', schemaFile: reading.beside.output?.file ?? null }, home, served);
  if (untried) {
    const reason = workflowNameReason(name);
    return yield* Effect.fail(
      new Invalid({
        message: untried.why,
        details: { kind: 'Agent', name, causes: [{ reason, ...(reason === 'Reserved' && { field: 'name' }) }] },
      }),
    );
  }
  const found = repo ? yield* agentSkillsFound(reading.dir, repo, home) : undefined;
  const theirs = repoSkillsRefusal(name, found ? repoOnlySkills(reading, repo, found) : [], yourSkillsDir(home));
  if (theirs)
    return yield* Effect.fail(
      new Invalid({ message: theirs, details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueInvalid' }] } }),
    );
  return reading;
});

/** The try asked (`TryAsked`) started: the run's id. Refuses, by kind, as the file's head says. */
export const tryAgent = Effect.fnUntraced(function* (asked: TryAsked) {
  const reading = yield* Effect.provideService(triedAgent(asked), StoreRoot, asked.home);
  const e = yield* EngineService;
  const tries = yield* runsKept({ inPlay: true }, (run) => (tryOf(run, asked.home)?.agent === asked.name ? [run] : []));
  const moving = (yield* judgedNow(e, asked.home, tries)).find((run) => run.moving);
  if (moving) {
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Agent', name: asked.name, causes: [{ reason: 'TryRunning' }] },
        message: `A try of ${asked.name} is still running (${moving.id}): one at a time. Wait for it to end — its page shows how it goes — then try again.`,
      }),
    );
  }
  const workflowDir = yield* tried(() => tryFolder(asked.name, digestOf([reading.source]), reading.keys, asked.home));
  const run = yield* Effect.provideService(startRun({ brief: asked.brief.trim(), repo: '', workflowDir }), StoreRoot, asked.home);
  return { id: run.id };
});
