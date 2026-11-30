/**
 * Whether a Factory written whole goes on (agent-orchestrator, `factoryApplyRefusal`), from the spec the store serves for it now (null
 * where no factory has the name) and the spec the write sends: `PUT /api/factories/:name`, which `apply` of a Factory calls from the port,
 * the CLI and the board. A write makes no factory: one is made by `nemia factory add`, so a write of a missing one is Missing, naming it.
 * A Factory's parts that are objects of their own — its hires, its volumes — are written as those objects, by `apply` of a Hire or a
 * Volume, and its template and its level by their own verbs (`nemia factory upgrade`, `nemia level`): a write whose spec changes any of
 * them is Invalid, naming each it changes, so the caller fixes them all at once. Every other field of the spec — its workflows and the
 * repository each works on, its harness settings, its revisions policy, its cost lines, its label values, its radius and its first
 * workflow — is the write's to change. Its kind is the api's answer; its words are nobody's law.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FactorySpec } from 'objects';

/** A field of a Factory's spec that a write of the Factory leaves as it is served, each written its own way. */
export type FactoryHeldField = 'hires' | 'volumes' | 'template' | 'level';

/** The held fields, in the order a refusal names them: the code keeps its own list, which `fieldsInOrder` holds to this one. */
const FACTORY_HELD_FIELDS: readonly FactoryHeldField[] = ['hires', 'volumes', 'template', 'level'];

/**
 * A refusal of a Factory's write: Missing where no factory has the name, or Invalid naming each held field the write changes, in
 * `FACTORY_HELD_FIELDS`' order; and its words, which say the command that does each.
 */
export type FactoryApplyRefused =
  | { readonly kind: 'Missing'; readonly message: string }
  | { readonly kind: 'Invalid'; readonly fields: readonly FactoryHeldField[]; readonly message: string };

/** Whether two records hold the same keys, each with the same value. */
const sameRecord = <V>(a: Readonly<Record<string, V>>, b: Readonly<Record<string, V>>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && a[k] === b[k]);
};

/** Whether two volumes lists hold the same volumes, field by field, in the same order. */
const sameVolumes = (a: FactorySpec['volumes'], b: FactorySpec['volumes']) =>
  a.length === b.length &&
  a.every((v, i) => {
    const w = b[i];
    return (
      w !== undefined &&
      v.path === w.path &&
      v.readOnly === w.readOnly &&
      v.name === w.name &&
      v.origin === w.origin &&
      v.claudeMd === w.claudeMd &&
      v.skills === w.skills
    );
  });

/** Whether two templates are the same: both absent, or the same source, version and parameters. */
const sameTemplate = (a: FactorySpec['template'], b: FactorySpec['template']) =>
  a === undefined || b === undefined
    ? a === b
    : a.source === b.source && a.version === b.version && sameRecord(a.params, b.params);

/** Whether `given` changes the held field `field` of `served`. */
const changes = (served: FactorySpec, given: FactorySpec, field: FactoryHeldField) =>
  field === 'hires'
    ? !sameRecord(served.hires, given.hires)
    : field === 'volumes'
      ? !sameVolumes(served.volumes, given.volumes)
      : field === 'template'
        ? !sameTemplate(served.template, given.template)
        : served.level !== given.level;

const factoryApplyRefusalSpec = spec<(served: FactorySpec | null, given: FactorySpec) => FactoryApplyRefused | null>({
  ensures: {
    missingIsMissing: {
      description: 'A write of a factory the store does not hold is Missing: a factory is made by nemia factory add, never by a write',
      condition: ({ input: [served], output }) => served !== null || output?.kind === 'Missing',
    },
    eachHeldChangeNamed: {
      description: 'Of a factory held, a held field the write changes is named by the refusal, and one it leaves is not',
      condition: ({ input: [served, given], output }) =>
        served === null ||
        FACTORY_HELD_FIELDS.every(
          (f) => changes(served, given, f) === (output !== null && output.kind === 'Invalid' && output.fields.includes(f)),
        ),
    },
    heldChangeIsInvalid: {
      description: 'Of a factory held, a write that changes a held field is Invalid',
      condition: ({ input: [served, given], output }) =>
        served === null || !FACTORY_HELD_FIELDS.some((f) => changes(served, given, f)) || output?.kind === 'Invalid',
    },
    restGoes: {
      description: 'Of a factory held, a write that leaves every held field as served goes on, whatever else it changes',
      condition: ({ input: [served, given], output }) =>
        served === null || FACTORY_HELD_FIELDS.some((f) => changes(served, given, f)) || output === null,
    },
    fieldsInOrder: {
      description: 'An Invalid names each field once, in the order of FACTORY_HELD_FIELDS',
      condition: ({ output }) =>
        output === null ||
        output.kind === 'Missing' ||
        output.fields.every((f, i) => i === 0 || FACTORY_HELD_FIELDS.indexOf(output.fields[i - 1] ?? f) < FACTORY_HELD_FIELDS.indexOf(f)),
    },
  },
});

/** `factoryApplyRefusal`'s type, which the function in `src/factory/` takes. */
export type FactoryApplyRefusal = Implementation<typeof factoryApplyRefusalSpec>;
