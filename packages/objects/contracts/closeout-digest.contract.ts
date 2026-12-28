/**
 * What a step's closeout is said as, read from its declared fields alone and never from the step's name: its digest (`digestOf`,
 * src/closeout-digest.ts): the lead field, a count per list, its choice and its values that are links. A field is read as
 * `digestFieldOf` hands it: by its widget (`widgetOf`, contracts/field-widget.contract.ts), whether it was given, whether it holds
 * nothing, its text where its value is a string and its length where its value is a list.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FieldWidget } from './field-widget.contract.ts';

/**
 * A declared field of a closeout, as the digest reads it: its name, the widget that draws it, whether the closeout gave
 * it, whether what it gave holds nothing (null, a blank string, an empty list, an object with no keys), its value where that is a string
 * (null for any other), and its length where that is a list (null for any other).
 */
export type DigestField = {
  readonly name: string;
  readonly widget: FieldWidget;
  readonly given: boolean;
  readonly empty: boolean;
  readonly text: string | null;
  readonly count: number | null;
};

/** A value the closeout handed on: its name, the value, and its link where the value is an address (null otherwise). */
export type DigestValue = { readonly name: string; readonly value: string; readonly link: string | null };

/**
 * What a closeout is said as in a few lines: its lead field's text (the board clamps it), a count for each list it holds, its choice
 * (the first field drawn as a word of a list it names, as `handsOver`), and the values it handed on that are links.
 */
export type CloseoutDigest = {
  readonly lead: { readonly field: string; readonly text: string } | null;
  readonly counts: readonly { readonly field: string; readonly count: number }[];
  readonly choice: { readonly field: string; readonly word: string } | null;
  readonly links: readonly { readonly name: string; readonly link: string }[];
};

/** Whether a field holds something: given, and not empty. */
const holds = (f: DigestField) => f.given && !f.empty;

/** Whether a field can lead: it holds a text drawn as prose. */
const leads = (f: DigestField) => holds(f) && f.widget === 'prose' && f.text !== null;

/** Whether a field is a list the digest counts: it holds at least one item. */
const listed = (f: DigestField) => holds(f) && f.count !== null && f.count > 0;

/** Whether a field can be the choice: it holds one of the words its schema lists. */
const chooses = (f: DigestField) => holds(f) && f.widget === 'words' && f.text !== null;

/** Whether a value is a link. */
const linked = (v: DigestValue) => v.link !== null;

const digestOfSpec = spec<(fields: readonly DigestField[], values: readonly DigestValue[]) => CloseoutDigest>({
  ensures: {
    leadIsTheFirstProse: {
      description:
        'The lead is the first field, in the schema order, that holds a text drawn as prose, its text whole; none where no field does',
      condition: ({ input: [fields], output }) => {
        const first = fields.find(leads);
        return first === undefined
          ? output.lead === null
          : output.lead !== null && output.lead.field === first.name && output.lead.text === first.text;
      },
    },
    oneCountPerList: {
      description: 'The digest counts exactly the lists that hold at least one item',
      condition: ({ input: [fields], output }) => output.counts.length === fields.filter(listed).length,
    },
    eachCountIsItsList: {
      description: 'Each count is a list field of the closeout, its length as given, in the schema order',
      condition: ({ input: [fields], output }) =>
        output.counts.every((c, i) => {
          const field = fields.filter(listed).at(i);
          return field !== undefined && c.field === field.name && c.count === field.count;
        }),
    },
    choiceIsTheFirstWord: {
      description: 'The choice is the first field that holds one of the words its schema lists, as given; none where no field does',
      condition: ({ input: [fields], output }) => {
        const first = fields.find(chooses);
        return first === undefined
          ? output.choice === null
          : output.choice !== null && output.choice.field === first.name && output.choice.word === first.text;
      },
    },
    oneLinkPerLinkedValue: {
      description: 'The digest draws exactly the values that are links',
      condition: ({ input: [, values], output }) => output.links.length === values.filter(linked).length,
    },
    eachLinkIsItsValue: {
      description: 'Each link is a value the closeout handed on, by its name and its link, in the order handed',
      condition: ({ input: [, values], output }) =>
        output.links.every((l, i) => {
          const value = values.filter(linked).at(i);
          return value !== undefined && l.name === value.name && l.link === value.link;
        }),
    },
  },
});

/** `digestOf`'s type, which src/closeout-digest.ts takes. */
export type DigestOf = Implementation<typeof digestOfSpec>;
