/**
 * What the form that creates a factory decides (src/lib/factoryForm.ts), the one form of the New factory page, `/new-factory`, and of
 * the welcome's factory step: which template it is on (`templateChoiceOf`), from what the address asks, what the person picked and the
 * templates the api read; and where a create the api refused, or its preview, is said (`refusalPlaceOf`), beside what caused it.
 * Level-triggered: the choice is read again from the templates as the api answers them now, never kept from an earlier read.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StatusReason } from 'objects';

/**
 * What the factory is made from: `template`, the template named; `none`, no template, an empty factory; `unchosen`, nothing yet, which
 * Create waits on.
 */
export type TemplateChoice =
  | { readonly kind: 'template'; readonly name: string }
  | { readonly kind: 'none' }
  | { readonly kind: 'unchosen' };

/**
 * What the choice is read from: `asked`, the template the address names (undefined for none); `picked`, what the person picked in the form
 * (undefined before a press); `readable`, the templates a factory can be made from, in the order the form offers them, each by the name the
 * api makes it by: a template Nemia builds in by its own, one a catalog lists as `<name>@<catalog>`.
 */
export type TemplateChoiceFacts = {
  readonly asked: string | undefined;
  readonly picked: TemplateChoice | undefined;
  readonly readable: readonly string[];
};

const templateChoiceOfSpec = spec<(facts: TemplateChoiceFacts) => TemplateChoice>({
  ensures: {
    thePersonsPickStands: {
      description: 'What the person picked is what the factory is made from, whatever the address asks',
      condition: ({ input: [f], output }) =>
        f.picked === undefined ||
        (output.kind === f.picked.kind && (f.picked.kind !== 'template' || (output.kind === 'template' && output.name === f.picked.name))),
    },
    theTemplateAskedIsChosen: {
      description: 'Before a pick, a template the address names and the api can make a factory from is the one chosen',
      condition: ({ input: [f], output }) =>
        !(f.picked === undefined && f.asked !== undefined && f.readable.includes(f.asked)) ||
        (output.kind === 'template' && output.name === f.asked),
    },
    noOtherInPlaceOfTheOneAsked: {
      description: 'Before a pick, an address that names a template no factory can be made from chooses nothing, never another template',
      condition: ({ input: [f], output }) =>
        !(f.picked === undefined && f.asked !== undefined && !f.readable.includes(f.asked)) || output.kind === 'unchosen',
    },
    theFirstOfferedElse: {
      description: 'Before a pick, where the address names no template, the first one offered is chosen',
      condition: ({ input: [f], output }) =>
        !(f.picked === undefined && f.asked === undefined && f.readable.length > 0) ||
        (output.kind === 'template' && output.name === f.readable.at(0)),
    },
    noneWhereNoneIsOffered: {
      description: 'Before a pick, where the address names no template and none is offered, the factory is made from none',
      condition: ({ input: [f], output }) =>
        !(f.picked === undefined && f.asked === undefined && f.readable.length === 0) || output.kind === 'none',
    },
  },
});

/** `templateChoiceOf`'s type, which src/lib/factoryForm.ts takes. */
export type TemplateChoiceOf = Implementation<typeof templateChoiceOfSpec>;

/**
 * Where the form says a refusal: under the name, under the template and its settings, in the place of the plan a catalog's template is
 * made by, or at the form's foot beside Create.
 */
export type RefusalPlace = 'name' | 'template' | 'plan' | 'form';

/** What a refused ask made the factory from: no template, one Nemia builds in, or one a catalog lists, made only by a plan previewed. */
export type MadeFrom = 'none' | 'builtin' | 'catalog';

/**
 * What a refused create, or the refused preview of one, is placed by: `status`, the answer's HTTP status, null where nothing answered;
 * `reason`, the answer's Status reason, null where it carries none; `fields`, the field each cause of the answer names; `from`, what the
 * factory was to be made from.
 */
export type RefusalFacts = {
  readonly status: number | null;
  readonly reason: StatusReason | null;
  readonly fields: readonly string[];
  readonly from: MadeFrom;
};

/** Whether the answer says the plan sent is the plan no more: a `Conflict`, where a name held already is `AlreadyExists`. */
const planMoved = (r: RefusalFacts) => r.from === 'catalog' && r.status === 409 && r.reason === 'Conflict';

/** Whether the refusal is of the name: a cause names the request's name, or the api holds it already. */
const ofTheName = (r: RefusalFacts) => r.fields.includes('payload.name') || (r.status === 409 && !planMoved(r));

const refusalPlaceOfSpec = spec<(refusal: RefusalFacts) => RefusalPlace>({
  ensures: {
    aNameHeldIsTheNames: {
      description: 'A conflict is said under the name, but one that says the plan sent is the plan no more',
      condition: ({ input: [r], output }) => !(r.status === 409 && !planMoved(r)) || output === 'name',
    },
    aNameRefusedIsTheNames: {
      description: "A refusal whose cause names the request's name is said under the name",
      condition: ({ input: [r], output }) => !r.fields.includes('payload.name') || output === 'name',
    },
    aCatalogsRefusalIsThePlans: {
      description:
        "Any other refusal of a catalog's template, its preview's or its create's, a plan that moved included, is said in the plan's place",
      condition: ({ input: [r], output }) => !(r.from === 'catalog' && !ofTheName(r)) || output === 'plan',
    },
    aTemplateRefusedIsTheTemplates: {
      description: 'What the api cannot make of a template Nemia builds in, or of its settings, is said under the template',
      condition: ({ input: [r], output }) => !(r.status === 422 && r.from === 'builtin' && !ofTheName(r)) || output === 'template',
    },
    theRestIsTheForms: {
      description: 'Any other refusal, a role that may not create or an api that did not answer, is said at the foot of the form',
      condition: ({ input: [r], output }) =>
        ofTheName(r) || r.from === 'catalog' || (r.status === 422 && r.from === 'builtin') || output === 'form',
    },
  },
});

/** `refusalPlaceOf`'s type, which src/lib/factoryForm.ts takes. */
export type RefusalPlaceOf = Implementation<typeof refusalPlaceOfSpec>;
