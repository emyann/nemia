/**
 * Whether a Factory written whole goes on (`factoryApplyRefusal`): the pure judgement of `PUT /api/factories/<name>`, which `nemia apply`
 * of a Factory sends. Its laws are `contracts/factory-apply.contract.ts`'s.
 */
import type { FactorySpec } from 'objects';
import { sameRecord, sameTemplate, sameVolumes } from './factory-same.ts';
import type { FactoryApplyRefusal, FactoryHeldField } from '../../contracts/factory-apply.contract.ts';

/** The fields of a Factory's spec a write leaves as served, in the order a refusal names them. */
const HELD_FIELDS: readonly FactoryHeldField[] = ['hires', 'volumes', 'template', 'level'];

/** The command that writes each held field, as a refusal names it. */
const HELD_FIXES: Readonly<Record<FactoryHeldField, string>> = {
  hires: 'nemia apply a Hire (nemia apply -f hire.yaml -n <factory>), or nemia delete hires/<workflow>.<step> -n <factory>',
  volumes: 'nemia apply a Volume (nemia apply -f volume.yaml -n <factory>), or nemia delete volumes/<name> -n <factory>',
  template: 'nemia factory upgrade <factory> --to <x.y.z>',
  level: 'nemia level <level> --factory <factory>',
};

/** Whether `given` changes the held field `field` of `served`. */
const changes = (served: FactorySpec, given: FactorySpec, field: FactoryHeldField) =>
  field === 'hires'
    ? !sameRecord(served.hires, given.hires)
    : field === 'volumes'
      ? !sameVolumes(served.volumes, given.volumes)
      : field === 'template'
        ? !sameTemplate(served.template, given.template)
        : served.level !== given.level;

/**
 * A Factory's write refused, or null where it goes on: `Missing` where no factory has the name, naming `nemia factory add`; `Invalid`
 * naming each of its hires, volumes, template and level the write changes, with the command that writes each.
 * @param served The spec the store serves for the factory now, or null where no factory has the name.
 * @param given The spec the write sends.
 */
export const factoryApplyRefusal: FactoryApplyRefusal = (served, given) => {
  if (served === null)
    return {
      kind: 'Missing',
      message:
        'no such factory: a factory is made by nemia factory add <name> [--volume <path|url>:rw], never by a write. Nothing was written.',
    };
  const fields = HELD_FIELDS.filter((f) => changes(served, given, f));
  if (fields.length === 0) return null;
  return {
    kind: 'Invalid',
    fields,
    message: `a write of a factory leaves its ${fields.join(', ')} as they are served: ${fields.map((f) => `${f}: ${HELD_FIXES[f]}`).join('; ')}. Nothing was written.`,
  };
};
