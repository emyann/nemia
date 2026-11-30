/**
 * The words of an Invalid write of a Factory: the command that writes each held field it changes. Pure, and it imports nothing of the
 * contract that assumes it (`factory-apply.contract.ts`).
 */

/** The command that writes each held field, as a refusal names it. */
const HELD_FIXES = {
  hires: 'nemia apply a Hire (nemia apply -f hire.yaml -n <factory>), or nemia delete hires/<workflow>.<step> -n <factory>',
  volumes: 'nemia apply a Volume (nemia apply -f volume.yaml -n <factory>), or nemia delete volumes/<name> -n <factory>',
  template: 'nemia factory upgrade <factory> --to <x.y.z>',
  level: 'nemia level <level> --factory <factory>',
} as const;

/** A field of a Factory's spec that a write of the Factory leaves as it is served. */
type HeldField = keyof typeof HELD_FIXES;

/**
 * The words of an Invalid write of a Factory: each held field it changes, with the command that writes it.
 * @param fields The held fields the write changes, in the order a refusal names them.
 */
export const heldWords = (fields: readonly HeldField[]) =>
  `a write of a factory leaves its ${fields.join(', ')} as they are served: ${fields.map((f) => `${f}: ${HELD_FIXES[f]}`).join('; ')}. Nothing was written.`;
