/**
 * Whether a Factory written whole goes on (`factoryApplyRefusal`): the pure judgement of `PUT /api/factories/<name>`, which `nemia apply`
 * of a Factory sends. Its laws are `contracts/factory-apply.contract.ts`'s.
 */
import { heldWords, sameLabelValues, sameRecord, sameRequiredLabels, sameTemplate, sameVolumes } from '../same/factory-same.ts';
import type { KeySettings } from './template-keys.ts';
import type { FactoryChanged, FactoryHeldField, HeldRefusal } from '../../../contracts/factory-apply.contract.ts';
import type { FactorySpec } from 'objects';

/** The parts of a Factory's spec a write leaves as served: all `factoryApplyRefusal` reads of the spec. */
type FactoryHeld = Pick<FactorySpec, FactoryHeldField>;

/** The fields of a Factory's spec a write leaves as served, in the order a refusal names them. */
const HELD_FIELDS: readonly FactoryHeldField[] = ['hires', 'volumes', 'template', 'labelValues', 'requiredLabels', 'firstWorkflow'];

/**
 * Which held field of the factory served as `served` a write of `given` changes: its hires, volumes and template, and, where it is made
 * from a template, each key the template writes, one left out counted as changed since the template's stands.
 * @param served The spec the store serves for the factory now.
 * @param given The spec the write sends.
 */
export const heldChanged = (served: FactoryHeld, given: FactoryHeld) => {
  const templated = served.template !== undefined;
  return {
    hires: !sameRecord(served.hires, given.hires),
    volumes: !sameVolumes(served.volumes, given.volumes),
    template: !sameTemplate(served.template, given.template),
    labelValues: templated && !sameLabelValues(served.labelValues, given.labelValues),
    requiredLabels: templated && !sameRequiredLabels(served.requiredLabels, given.requiredLabels),
    firstWorkflow: templated && served.firstWorkflow !== given.firstWorkflow,
  } satisfies FactoryChanged;
};

/** What a write of a factory the store does not hold changes: nothing. */
const UNCHANGED: FactoryChanged = {
  hires: false,
  volumes: false,
  template: false,
  labelValues: false,
  requiredLabels: false,
  firstWorkflow: false,
};

/**
 * Whether a write of a Factory goes on, from whether the store holds it and which held field it changes: NotFound where it holds none,
 * Invalid naming each held field changed, null where the rest alone changes.
 * @param held Whether the store holds a factory of the name.
 * @param changed Which held field the write changes.
 * @param writing The settings that write each key the factory's template writes, which the refusal's words name.
 * @public
 */
export const heldRefusal: HeldRefusal = (held, changed, writing) => {
  if (!held)
    return {
      kind: 'NotFound',
      message:
        'no such factory: a factory is made by nemia factory add <name> [--volume <path|url>:rw], never by a write. Nothing was written.',
    };
  const fields = HELD_FIELDS.filter((f) => changed[f]);
  if (fields.length === 0) return null;
  return { kind: 'Invalid', fields, message: heldWords(fields, writing) };
};

/**
 * A Factory's write refused, or null where it goes on: `NotFound` where no factory has the name, naming `nemia factory add`; `Invalid`
 * naming each held field the write changes (`heldChanged`), with what writes each.
 * @param served The spec the store serves for the factory now, or null where no factory has the name.
 * @param given The spec the write sends.
 * @param writing The settings that write each key the factory's template writes, by the key.
 */
export const factoryApplyRefusal = (served: FactoryHeld | null, given: FactoryHeld, writing: KeySettings) =>
  heldRefusal(served !== null, served === null ? UNCHANGED : heldChanged(served, given), writing);
