/**
 * Where a thing stands in a list, which the template inspector's contract declares with what its laws lean on
 * (`contracts/template-inspector.contract.ts`): `findIndex` is not modelled by the verifier (tsverify's `docs/reads.md`).
 */

/**
 * Where the setting called `name` stands among `settings`, -1 where none is called so.
 * @param settings The settings, in the template's order.
 * @param name The name asked for.
 */
export const settingPlace = (settings: readonly { readonly name: string }[], name: string) => settings.findIndex((s) => s.name === name);

/**
 * Where the first setting of `group` stands among `settings`, -1 where none is.
 * @param settings The settings, in the template's order.
 * @param group The group asked for, null for no group.
 */
export const groupPlace = (settings: readonly { readonly group: string | null }[], group: string | null) =>
  settings.findIndex((s) => s.group === group);

/**
 * Where the hire of the step `at` stands among `hires`, -1 where none is.
 * @param hires The hires, in order.
 * @param at The step asked for, as `<workflow>/<step>`.
 */
export const hirePlace = (hires: readonly { readonly at: string }[], at: string) => hires.findIndex((h) => h.at === at);
