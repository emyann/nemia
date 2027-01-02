/**
 * Whether a Factory written whole goes on (agent-orchestrator, `heldRefusal`), from whether the store holds the factory and which of
 * its held fields the write changes: `PUT /api/factories/:name`, which `apply` of a Factory calls from the port, the CLI and the board.
 * A write makes no factory: one is made by `nemia factory add`, so a write of a missing one is NotFound, naming it. A Factory's parts
 * that are objects of their own — its hires, its volumes — are written as those objects, by `apply` of a Hire or a Volume, and its
 * template by their own verbs (`nemia factory upgrade`): a write whose spec changes any of them is Invalid,
 * naming each it changes, so the caller fixes them all at once. So are the keys the template of a factory made from one writes, its label
 * values, its required labels and its first workflow: a write would save none of them, and they change by the setting that writes each, or
 * by an upgrade. A factory made from no template keeps them itself, and a write changes them. Every other field of the spec — its workflows
 * and the repository each works on, its harness settings, its revisions policy, its cost lines and its settings — is the write's to change.
 * Its kind is the api's answer; its words are nobody's law. Whether a field the factory holds so changed is the caller's reading of the two
 * specs (`factoryApplyRefusal`), handed here as a boolean for each, and the settings that write its keys are handed on to the words alone.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import type { KeySettings } from '../src/factory/apply/template-keys.ts';
import { heldWords } from '../src/factory/same/factory-same.ts';

/** A field of a Factory's spec that a write of the Factory leaves as it is served, each written its own way. */
export type FactoryHeldField = 'hires' | 'volumes' | 'template' | 'labelValues' | 'requiredLabels' | 'firstWorkflow';

/** Which held field of a Factory a write changes. */
export type FactoryChanged = { readonly [F in FactoryHeldField]: boolean };

/** The held fields, in the order a refusal names them: the code keeps its own list, which `fieldsInOrder` holds to this one. */
const FACTORY_HELD_FIELDS: readonly FactoryHeldField[] = ['hires', 'volumes', 'template', 'labelValues', 'requiredLabels', 'firstWorkflow'];

/** Where a held field stands in the order a refusal names them. */
const rank = (f: FactoryHeldField) =>
  f === 'hires' ? 0 : f === 'volumes' ? 1 : f === 'template' ? 2 : f === 'labelValues' ? 3 : f === 'requiredLabels' ? 4 : 5;

/**
 * A refusal of a Factory's write: NotFound where no factory has the name, or Invalid naming each held field the write changes, in
 * `FACTORY_HELD_FIELDS`' order; and its words, which say the command that does each.
 */
export type FactoryApplyRefused =
  | { readonly kind: 'NotFound'; readonly message: string }
  | { readonly kind: 'Invalid'; readonly fields: readonly FactoryHeldField[]; readonly message: string };

/** The words of an Invalid: some pure function of the fields it names and the settings that write them, which the laws read no further. */
export const wording = [assume(heldWords, { pure: true })];

const heldRefusalSpec = spec<(held: boolean, changed: FactoryChanged, writing: KeySettings) => FactoryApplyRefused | null>({
  ensures: {
    missingIsNotFound: {
      description: 'A write of a factory the store does not hold is NotFound: a factory is made by nemia factory add, never by a write',
      condition: ({ input: [held], output }) => held || output?.kind === 'NotFound',
    },
    eachHeldChangeNamed: {
      description: 'Of a factory held, a held field the write changes is named by the refusal, and one it leaves is not',
      condition: ({ input: [held, changed], output }) =>
        !held ||
        FACTORY_HELD_FIELDS.every((f) => changed[f] === (output !== null && output.kind === 'Invalid' && output.fields.includes(f))),
    },
    heldChangeIsInvalid: {
      description: 'Of a factory held, a write that changes a held field is Invalid',
      condition: ({ input: [held, changed], output }) =>
        !held || !FACTORY_HELD_FIELDS.some((f) => changed[f]) || output?.kind === 'Invalid',
    },
    restGoes: {
      description: 'Of a factory held, a write that leaves every held field as served goes on, whatever else it changes',
      condition: ({ input: [held, changed], output }) => !held || FACTORY_HELD_FIELDS.some((f) => changed[f]) || output === null,
    },
    fieldsInOrder: {
      description: 'An Invalid names each field once, in the order of FACTORY_HELD_FIELDS',
      condition: ({ output }) =>
        output === null ||
        output.kind === 'NotFound' ||
        output.fields.every((f, i) => i === 0 || rank(output.fields[i - 1] ?? f) < rank(f)),
    },
  },
});

/** `heldRefusal`'s type, which the function in `src/factory/` takes. */
export type HeldRefusal = Implementation<typeof heldRefusalSpec>;
