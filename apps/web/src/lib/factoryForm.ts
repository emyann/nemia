/**
 * What the form that creates a factory decides (`FactoryForm`, components/factory): the template it is on (`templateChoiceOf`) and where
 * a create the api refused is said (`refusalPlaceOf`), both proved by `contracts/factory-form.contract.ts`. Pure, over what the address
 * asks, what the person picked and the templates as the api reads them now.
 */
import type { RefusalPlaceOf, TemplateChoiceOf } from '../../contracts/factory-form.contract.ts';

export type { MadeFrom, RefusalPlace, TemplateChoice } from '../../contracts/factory-form.contract.ts';

/**
 * What the factory is made from: the person's pick, else the template the address names where one can be made from it, and nothing where
 * it cannot; with none named, the first one offered, or no template where none is. A template a catalog lists is named `<name>@<catalog>`.
 */
export const templateChoiceOf: TemplateChoiceOf = ({ asked, picked, readable }) => {
  if (picked !== undefined) return picked;
  if (asked !== undefined) return readable.includes(asked) ? { kind: 'template', name: asked } : { kind: 'unchosen' };
  const first = readable.at(0);
  return first === undefined ? { kind: 'none' } : { kind: 'template', name: first };
};

/**
 * Where a refused create, or the refused preview of one, is said: under the name where the api holds it already or refuses it; in the
 * plan's place for a template a catalog lists, a plan that moved included; under the template where it cannot make of one Nemia builds in,
 * or of its settings, a factory; else at the form's foot.
 */
export const refusalPlaceOf: RefusalPlaceOf = ({ status, reason, fields, from }) => {
  const moved = from === 'catalog' && status === 409 && reason === 'Conflict';
  if (fields.includes('payload.name') || (status === 409 && !moved)) return 'name';
  if (from === 'catalog') return 'plan';
  return status === 422 && from === 'builtin' ? 'template' : 'form';
};
