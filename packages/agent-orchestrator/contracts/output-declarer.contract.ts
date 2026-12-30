/**
 * Who declares one field of the output a step signs off with (agent-orchestrator, src/keys/merged-output.ts, `declarerOf`), as the
 * Workflow's steps and a run's closeouts both serve it. The loader records it where it merges an agent's output with the step's
 * (`mergedOutput`); a step with no agent declares each field itself; and a run frozen before that was recorded, whose step had an agent,
 * cannot say.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { OutputDeclarer } from 'objects';

/**
 * A step as this reads it: its name, the agent it hires, absent for none, and its output, absent for none: the schema file its `output:`
 * line names, and who declares each field where the loader recorded it.
 */
export type DeclaringStep = {
  readonly name: string;
  readonly agent?: { readonly name: string } | undefined;
  readonly output?: { readonly file: string; readonly owners?: Readonly<Record<string, OutputDeclarer>> | undefined } | undefined;
};

/** Whether the loader recorded who declares the output's fields. */
const recorded = (step: DeclaringStep) => step.output?.owners !== undefined;

/** Whether two declarers are the same one. */
const same = (a: OutputDeclarer, b: OutputDeclarer) => a.by === b.by && a.name === b.name && a.file === b.file;

const declarerOfSpec = spec<(step: DeclaringStep, field: string) => OutputDeclarer | null>({
  ensures: {
    asRecorded: {
      description: 'Where the loader recorded who declares the fields, a field recorded has the declarer recorded for it',
      condition: ({ input: [step, field], output }) =>
        Object.entries(step.output?.owners ?? {}).every(([name, by]) => name !== field || (output !== null && same(output, by))),
    },
    noneWhereNotRecorded: {
      description: 'Where the loader recorded who declares the fields, a field it did not record has no declarer',
      condition: ({ input: [step, field], output }) =>
        step.output?.owners === undefined || Object.hasOwn(step.output.owners, field) || output === null,
    },
    aloneItDeclaresItsOwn: {
      description: 'A step with no agent, none recorded, declares the field itself, by its name and the schema file its output line names',
      condition: ({ input: [step], output }) =>
        step.output === undefined ||
        recorded(step) ||
        step.agent !== undefined ||
        (output !== null && output.by === 'step' && output.name === step.name && output.file === step.output.file),
    },
    notKnownIsNotGuessed: {
      description: 'A step with an agent, none recorded, does not know who declares the field, and names neither',
      condition: ({ input: [step], output }) => recorded(step) || step.agent === undefined || output === null,
    },
    noneOfNoOutput: {
      description: 'A step that declares no output has no declarer',
      condition: ({ input: [step], output }) => step.output !== undefined || output === null,
    },
  },
});

/** `declarerOf`'s type, which src/keys/merged-output.ts takes. */
export type DeclarerOf = Implementation<typeof declarerOfSpec>;
