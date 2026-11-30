/**
 * Whether a Factory written whole goes on (`factoryApplyRefusal`): the pure judgement of `PUT /api/factories/<name>`, which `nemia apply`
 * of a Factory sends. Its laws are `contracts/factory-apply.contract.ts`'s.
 */
import { sameRecord, sameTemplate, sameVolumes } from './factory-same.ts';
import { heldWords } from './held-words.ts';
import type { FactoryHeldField, HeldRefusal } from '../../contracts/factory-apply.contract.ts';
import type { FactorySpec } from 'objects';

/** The parts of a Factory's spec a write leaves as served: all `factoryApplyRefusal` reads of the spec. */
type FactoryHeld = Pick<FactorySpec, 'hires' | 'volumes' | 'template' | 'level'>;

/** The fields of a Factory's spec a write leaves as served, in the order a refusal names them. */
const HELD_FIELDS: readonly FactoryHeldField[] = ['hires', 'volumes', 'template', 'level'];

/** Whether `given` changes the held field `field` of `served`. */
const changes = (served: FactoryHeld, given: FactoryHeld, field: FactoryHeldField) =>
  field === 'hires'
    ? !sameRecord(served.hires, given.hires)
    : field === 'volumes'
      ? !sameVolumes(served.volumes, given.volumes)
      : field === 'template'
        ? !sameTemplate(served.template, given.template)
        : served.level !== given.level;

/**
 * Whether a write of a Factory goes on, from whether the store holds it and which held field it changes: Missing where it holds none,
 * Invalid naming each held field changed, null where the rest alone changes.
 * @param held Whether the store holds a factory of the name.
 * @param changed Which of the hires, volumes, template and level the write changes.
 * @public
 */
export const heldRefusal: HeldRefusal = (held, changed) => {
  if (!held)
    return {
      kind: 'Missing',
      message:
        'no such factory: a factory is made by nemia factory add <name> [--volume <path|url>:rw], never by a write. Nothing was written.',
    };
  const fields = HELD_FIELDS.filter((f) => changed[f]);
  if (fields.length === 0) return null;
  return { kind: 'Invalid', fields, message: heldWords(fields) };
};

/**
 * A Factory's write refused, or null where it goes on: `Missing` where no factory has the name, naming `nemia factory add`; `Invalid`
 * naming each of its hires, volumes, template and level the write changes, with the command that writes each.
 * @param served The spec the store serves for the factory now, or null where no factory has the name.
 * @param given The spec the write sends.
 */
export const factoryApplyRefusal = (served: FactoryHeld | null, given: FactoryHeld) =>
  heldRefusal(served !== null, {
    hires: served !== null && changes(served, given, 'hires'),
    volumes: served !== null && changes(served, given, 'volumes'),
    template: served !== null && changes(served, given, 'template'),
    level: served !== null && changes(served, given, 'level'),
  });
