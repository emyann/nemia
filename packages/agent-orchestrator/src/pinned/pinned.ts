/**
 * What a filing is pinned on: the revisions of a step's agent and skills, and the closeout schema it is given. Pure, and its folder's face.
 *
 * Here rather than in `filed/filed.ts` so the round's pure code may read it: `filed.ts` reads the retry's words, which the round reads too,
 * and a folder of the format may not need a folder that needs it (`test/layout.test.ts`).
 */
import type { OwesFrozenSteps } from '../../contracts/owes-frozen-steps.contract.ts';
import type { FiledFields } from '../../contracts/filed-fields.contract.ts';
import { closeoutHashOf, type Closeout } from '../closeout/index.ts';
import { outputFields } from '../step/step.ts';
import type { Pin } from '../revisions/revisions.ts';
import type { Run, StepRecord } from '../record/record.ts';
import type { StepSpec } from '../workflow.ts';

/** As much of a pass's filing as the two below read: the run's pins, and the steps the run froze. */
type PinsRead = { run: Pick<Run, 'pinned'>; reads: { steps: readonly StepSpec[] } };

/**
 * The agent and skill pins one step is filed on, off the run's pins: what the step's own record keeps, so a finished step says which
 * revisions it ran on once a refresh has moved the run's own past them. None for a step with no agent.
 * @param step The step, whose agent and its skills are read.
 * @param pins The run's pins, of every agent and skill it resolved.
 */
const stepPins = (step: StepSpec, pins: readonly Pin[]) => {
  const agent = step.agent;
  if (!agent) return [];
  const names = new Set(agent.skills ?? []);
  return pins.filter((p) => (p.kind === 'agent' && p.name === agent.name) || (p.kind === 'skill' && names.has(p.name)));
};

/**
 * What a step's record keeps of the filing: the agent and skill revisions it was filed on (`stepPins`), and the digest of the closeout
 * schema it was given (`closeoutHashOf`). Written at every filing, so a step that has finished says which revisions its try ran on even
 * once a refresh has moved the run's own past them. Nothing for a step the steps given do not hold. Pure.
 * @param f The run's pins and the steps it is filed from.
 * @param step The step filed, or undefined where the steps given do not hold it.
 */
export const filedOn = (f: PinsRead, step: StepSpec | undefined) => {
  if (!step) return {};
  const own = stepPins(step, f.run.pinned ?? []);
  return { ...(own.length ? { pinned: own } : {}), closeoutHash: closeoutHashOf(step, f.reads.steps), declared: outputFields(step) };
};

/**
 * Which of the fields its `output:` declares a step's try owes (contract `filed-fields.contract.ts`): those it was filed with
 * (`StepRecord.declared`), whatever its run follows later. A record written before they were kept owes what the step declares `now`
 * where its schema has not `moved` since it was filed, and where it has, those of them its closeout `gave`: the harness held it to the
 * schema it was handed, so a field it lacks is one that schema did not ask. Pure.
 * @param filed What the step's record kept at the filing: the fields it was filed with, where kept, and whether its schema has moved.
 * @param now The fields the step's `output:` declares now.
 * @param gave The fields its closeout gave.
 * @public
 */
export const filedFields: FiledFields = (filed, now, gave) => {
  const declared = filed.declared;
  if (declared !== undefined) return declared.slice();
  if (!filed.moved) return now.slice();
  return now.filter((f) => gave.includes(f));
};

/**
 * The session a filing continues, or none where the closeout schema has moved since that session was filed: a session is asked for its
 * closeout by the tool it was given, and asked in another shape would pay for the whole conversation again for an answer in the wrong one.
 * `record` is the filing step's own record, whosever session it continues: what is compared is the schema this step was last filed with,
 * never another step's, so a `resume:` whose schema differs from the step it resumes — which `docs/features.md` allows on purpose — still
 * continues that session, and pays one fresh session only when its own schema moves.
 *
 * A record with no `closeoutHash`, written before this was kept, resumes as it always did: the hash says a schema moved, and an absent one
 * says nothing. Pure.
 * @param session The session the filing would continue, or undefined for none.
 * @param step The step filed, whose closeout schema is digested.
 * @param f The run's pins and the steps it is filed from.
 * @param record The filing step's own record, or undefined where it has none.
 */
export const resumeOn = (session: string | undefined, step: StepSpec, f: PinsRead, record: StepRecord | undefined) =>
  (record?.closeoutHash === undefined || record.closeoutHash === closeoutHashOf(step, f.reads.steps) ? session : undefined) satisfies
    | string
    | undefined;

/**
 * A run as its record is read, each step's record written before `declared` was kept given the fields its try was filed with, where they
 * are known: its closeout schema's digest (`closeoutHash`) is the one its step is filed with now, so the step declares now what it did
 * then. Where the digest has moved, the record is left without them, which `filedOwed` reads as moved. Read on every read of the record
 * (`readRun`), so nothing is carried: the digest is compared here, outside what a pass judges, since a judgement reads no hash. Pure.
 * @param run The run as its record is read: its steps' records.
 * @param steps The steps the run froze.
 */
export const keptDeclared = <R extends Pick<Run, 'steps'>>(run: R, steps: readonly StepSpec[]) => {
  const kept = Object.entries(run.steps).map(([name, record]) => {
    const step = steps.find((s) => s.name === name);
    const hash = record.declared === undefined ? record.closeoutHash : undefined;
    const unmoved = hash !== undefined && step !== undefined && hash === closeoutHashOf(step, steps);
    return [name, unmoved ? { ...record, declared: outputFields(step) } : record] as const;
  });
  return { ...run, steps: Object.fromEntries(kept) };
};

/**
 * Whether a run's step records need its frozen steps to be read: one filed before `declared` was kept (a closeout digest and no fields)
 * takes its fields from them (`keptDeclared`), any other takes nothing. Pure.
 * @param records The run's step records.
 */
export const owesFrozenSteps: OwesFrozenSteps = (records) =>
  records.some((record) => record.closeoutHash !== undefined && record.declared === undefined);

/**
 * The fields of its `output:` a step's closeout `said` owes on the try it is on, as that try was filed (`filedFields`): those its record
 * kept at the filing (`declared`), so a revision its run followed after it adds none. A record with none but a digest of its closeout
 * schema is one whose schema has moved since it was filed (`keptDeclared` gave the others theirs): it owes those of the fields declared
 * now its closeout gave. A record with neither owes what the step declares now.
 * @param step The step, whose `output:` is read.
 * @param run The run, whose record of the step is read.
 * @param said The step's closeout, or undefined where it has none.
 */
export const filedOwed = (step: StepSpec, run: Pick<Run, 'steps'>, said: Closeout | undefined) => {
  const record = run.steps[step.name];
  const declared = record?.declared;
  const moved = declared === undefined && record?.closeoutHash !== undefined;
  return filedFields({ ...(declared ? { declared } : {}), moved }, outputFields(step), Object.keys(said?.output ?? {}));
};
