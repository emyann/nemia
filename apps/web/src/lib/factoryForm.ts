/**
 * What the form that creates a factory decides (`FactoryForm`, components/factory): the template it is on (`templateChoiceOf`) and where
 * a create the api refused is said (`refusalPlaceOf`), both proved by `contracts/factory-form.contract.ts`. Pure, over what the address
 * asks, what the person picked and the templates as the api reads them now.
 */
import type { RefusalPlaceOf, TemplateChoiceOf } from '../../contracts/factory-form.contract.ts';

export type { RefusalPlace, TemplateChoice } from '../../contracts/factory-form.contract.ts';

/**
 * What the factory is made from: the person's pick, else the template the address names where one can be made from it, and nothing where
 * it cannot; with none named, the first one offered, or no template where none is.
 */
export const templateChoiceOf: TemplateChoiceOf = ({ asked, picked, readable }) => {
  if (picked !== undefined) return picked;
  if (asked !== undefined) return readable.includes(asked) ? { kind: 'template', name: asked } : { kind: 'unchosen' };
  const first = readable.at(0);
  return first === undefined ? { kind: 'none' } : { kind: 'template', name: first };
};

/**
 * Where a refused create is said: under the name where the api holds it already or refuses it, under the template where it cannot make
 * of the one sent, or of its settings, a factory, else at the form's foot.
 */
export const refusalPlaceOf: RefusalPlaceOf = ({ status, fields, templated }) => {
  if (status === 409 || fields.includes('payload.name')) return 'name';
  return status === 422 && templated ? 'template' : 'form';
};
