/**
 * Which workflows may name a Secret at all: one of the factory's own tree, of the store or of Nemia's own, whose files change only by a
 * write a person approves (`namesSecrets`). A repository's branch may write any other, and would hand itself a value nobody agreed to.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { SecretUse } from '../../contracts/secret-awaited.contract.ts';
import { StoreRoot } from '../config/root.store.ts';
import { DEFAULT_NAMESPACE, type Factory } from '../factory/factory.ts';
import { BUILTIN_WORKFLOWS } from '../folder/folder.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { stepUses, useLine } from './step-uses.ts';
import type { StepSpec } from '../step/step.ts';
import { namesSecrets } from '../variables/variable.ts';

/** A folder with its links resolved, or as it is where it is not there. */
const resolved = (dir: string) => {
  try {
    return fs.realpathSync(dir);
  } catch {
    return path.resolve(dir);
  }
};

/**
 * Whether the workflow in `dir` may name a Secret, in the factory `factory` of the store `home`.
 * @param home The store's root.
 * @param tree The factory's own tree; undefined where it has none.
 * @param dir The workflow's folder.
 */
export const mayNameSecrets = (home: string, tree: string | undefined, dir: string) =>
  namesSecrets(
    resolved(dir),
    [...(tree === undefined ? [] : [path.join(tree, 'workflows')]), path.join(home, 'workflows'), BUILTIN_WORKFLOWS].map(resolved),
  );

/**
 * The steps `steps` of the workflow in `dir`, refused (`Invalid`, each place that names a key) where one names a Secret and the workflow
 * is kept where a repository's branch may change it.
 * @param factory The factory it is read for, or undefined for the default one.
 * @param dir The workflow's folder.
 * @param steps The workflow's steps, as they load.
 */
export const secretsKeptIn = Effect.fnUntraced(function* <Steps extends readonly StepSpec[]>(
  factory: Factory | undefined,
  dir: string,
  steps: Steps,
) {
  const named = steps.flatMap((step) => stepUses(step.name, step).map((use) => ({ step: step.name, use })));
  if (named.length === 0 || mayNameSecrets(yield* StoreRoot, factory?.tree, dir)) return steps;
  const workflow = path.basename(path.resolve(dir));
  const move =
    factory?.tree === undefined
      ? `copy its folder into the store, where no branch writes: cp -r ${dir} ${path.join(yield* StoreRoot, 'workflows', workflow)}`
      : `write the workflow into the factory: nemia get workflows/${workflow} -o yaml > ${workflow}.yaml, then nemia apply -f ${workflow}.yaml -n ${factory.name}`;
  return yield* Effect.fail(
    new Invalid({
      message: `The workflow ${workflow} names a Secret, and ${dir} is no folder of the factory ${factory?.name ?? DEFAULT_NAMESPACE}: whoever changes it would be given the value. ${named.map(({ step, use }) => useLine(step, use)).join('; ')}. To give it, ${move}.`,
      details: {
        kind: 'Workflow',
        name: workflow,
        causes: named.map(({ step, use }) => ({ reason: 'FieldValueInvalid', field: `steps.${step}.${fieldOf(step, use)}` })),
      },
    }),
  );
});

/** The field of the step `step` the use `use` is written in. */
const fieldOf = (step: string, use: SecretUse) =>
  use.by.kind === 'Check' ? `checks.${use.by.name.slice(step.length + 1)}.env.${use.by.as}` : `env.${use.by.as}`;
