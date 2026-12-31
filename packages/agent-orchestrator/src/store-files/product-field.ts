/**
 * The `?fieldSelector=` of the list of products (`productSelected`): `spec.run`, `spec.step`, `spec.factory`, `status.state` and
 * `status.owner`, each once and equal to one value (`=` or `==`), joined by commas, all of which a product must keep. The factory of a run
 * that is there is the list's namespace, never a term: `spec.factory` is the deleted factory a kept file came from. Pure.
 */
import { PRODUCT_OWNERS, PRODUCT_STATES, type ProductOwner, type ProductState } from 'objects';
import { Invalid } from '../refusal/refusal.ts';

/**
 * What a selector keeps of the products: those of one run, of one step's name, from one deleted factory, in one state, and whose run is
 * there or gone, each only where it is asked.
 */
export type ProductSelected = {
  readonly run?: string;
  readonly step?: string;
  readonly factory?: string;
  readonly state?: ProductState;
  readonly owner?: ProductOwner;
};

/** A term: its field, and what it equals. */
const TERM = /^([^=!]+)==?([^=!]+)$/;

/** The selector's refusal: it names the terms the list takes. */
const badTerm = (term: string) =>
  new Invalid({
    details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.fieldSelector' }] },
    message: `${JSON.stringify(term)} is no term the list of products takes: spec.run=<run>, spec.step=<step>, spec.factory=<deleted factory>, status.state=<${PRODUCT_STATES.join('|')}> and status.owner=<${PRODUCT_OWNERS.join('|')}>, each once, joined by commas`,
  });

/** `selected` with the term `text` added; null where it is none, or its field is said already. */
const withTerm = (selected: ProductSelected, text: string) => {
  const [, field, value = ''] = TERM.exec(text) ?? [];
  if (field === 'spec.run' && selected.run === undefined) return { ...selected, run: value } satisfies ProductSelected;
  if (field === 'spec.step' && selected.step === undefined) return { ...selected, step: value } satisfies ProductSelected;
  if (field === 'spec.factory' && selected.factory === undefined) return { ...selected, factory: value } satisfies ProductSelected;
  const owner = PRODUCT_OWNERS.find((one) => one === value);
  if (field === 'status.owner' && selected.owner === undefined && owner !== undefined)
    return { ...selected, owner } satisfies ProductSelected;
  const state = PRODUCT_STATES.find((one) => one === value);
  if (field === 'status.state' && selected.state === undefined && state !== undefined)
    return { ...selected, state } satisfies ProductSelected;
  return null;
};

/**
 * What the field selector `text` keeps, everything where none is given; `Invalid`, naming the terms there are, where one of its terms is
 * none of them, or says a field twice.
 * @param text The selector, as a request passed it.
 */
export const productSelected = (text: string | undefined) => {
  let selected: ProductSelected = {};
  for (const term of (text ?? '').split(',').map((one) => one.trim())) {
    if (term === '') continue;
    const more = withTerm(selected, term);
    if (more === null) return badTerm(term);
    selected = more;
  }
  return selected;
};
