/**
 * What the form that creates a factory decides (src/lib/factoryForm.ts), the one form of the New factory page, `/new-factory`, and of
 * the welcome's factory step: which template it is on (`templateChoiceOf`), from what the address asks, what the person picked and the
 * templates the api read; and where a create the api refused is said (`refusalPlaceOf`), beside what caused it. Level-triggered: the
 * choice is read again from the templates as the api answers them now, never kept from an earlier read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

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
 * (undefined before a press); `readable`, the names of the templates a factory can be made from, in the order the form offers them.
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

/** Where the form says a refusal: under the name, under the template and its parameters, or at the form's foot beside Create. */
export type RefusalPlace = 'name' | 'template' | 'form';

/**
 * What a refused create is placed by: `status`, the answer's HTTP status, null where nothing answered; `fields`, the field each cause of
 * the answer names; `templated`, whether the create sent a template.
 */
export type RefusalFacts = {
  readonly status: number | null;
  readonly fields: readonly string[];
  readonly templated: boolean;
};

const refusalPlaceOfSpec = spec<(refusal: RefusalFacts) => RefusalPlace>({
  ensures: {
    aNameHeldIsTheNames: {
      description: 'A conflict is said under the name: the form sends no plan and no volume, so only the name can be held already',
      condition: ({ input: [r], output }) => r.status !== 409 || output === 'name',
    },
    aNameRefusedIsTheNames: {
      description: "A refusal whose cause names the request's name is said under the name",
      condition: ({ input: [r], output }) => !r.fields.includes('payload.name') || output === 'name',
    },
    aTemplateRefusedIsTheTemplates: {
      description: 'What the api cannot make of the template sent, or of its settings, is said under the template',
      condition: ({ input: [r], output }) =>
        !(r.status === 422 && r.templated && !r.fields.includes('payload.name')) || output === 'template',
    },
    theRestIsTheForms: {
      description: 'Any other refusal, a role that may not create or an api that did not answer, is said at the foot of the form',
      condition: ({ input: [r], output }) =>
        r.status === 409 || r.fields.includes('payload.name') || (r.status === 422 && r.templated) || output === 'form',
    },
  },
});

/** `refusalPlaceOf`'s type, which src/lib/factoryForm.ts takes. */
export type RefusalPlaceOf = Implementation<typeof refusalPlaceOfSpec>;
