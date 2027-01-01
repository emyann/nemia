/**
 * What a preview's made sample takes for one schema (`sampleSourceOf`, src/view-preview/sample.ts): asked of each declared field, and of
 * each property and item inside one, so a view can be seen filled before any run has given an output. The author's own words come first
 * (an example, then a default), then what the schema lists, then its branches, then its type. The value itself is made by the caller from
 * the source answered here; the same schema has the same source, since nothing else is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FieldShape } from 'objects';

/** A JSON Schema's `type` word. */
export type SampleType = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'null';

/**
 * What a schema says that a sample can be taken from: the shape its field named (null for none, and for any schema inside a field),
 * whether it gives at least one of `examples`, whether it gives a `default`, whether it lists its values (`const`, or an `enum` that is
 * not empty), whether it has branches (`anyOf` or `oneOf`, not empty), and its `type` as a list (empty where it names none).
 */
export type SchemaSaid = {
  readonly shape: FieldShape | null;
  readonly example: boolean;
  readonly default: boolean;
  readonly listed: boolean;
  readonly branches: boolean;
  readonly types: readonly SampleType[];
};

/** Where a sample is taken from; `type` is said only where the schema's type is what decides. */
export type SampleSource =
  | { readonly from: 'shape' | 'example' | 'default' | 'listed' | 'branch' }
  | { readonly from: 'type'; readonly type: SampleType };

/** Whether the author gave a value of their own. */
const authored = (said: SchemaSaid) => said.example || said.default;

const sampleSourceSpec = spec<(said: SchemaSaid) => SampleSource>({
  ensures: {
    aShapeHasItsFixedSample: {
      description: "A field takes its shape's fixed sample exactly when its schema names a shape",
      condition: ({ input: [said], output }) => (output.from === 'shape') === (said.shape !== null),
    },
    theAuthorsExampleComesFirst: {
      description: 'With no shape, a schema that gives an example is filled with it, whatever else it says',
      condition: ({ input: [said], output }) => (output.from === 'example') === (said.shape === null && said.example),
    },
    thenTheDefault: {
      description: 'A default is taken exactly when there is no shape and no example',
      condition: ({ input: [said], output }) => (output.from === 'default') === (said.shape === null && !said.example && said.default),
    },
    aListedValueIsNeverMadeUp: {
      description: 'A schema that lists its values is filled with one of them, unless the author gave a value',
      condition: ({ input: [said], output }) => (output.from === 'listed') === (said.shape === null && !authored(said) && said.listed),
    },
    branchesBeforeTheType: {
      description: 'A schema with branches is filled from one of them, where nothing above gives a value',
      condition: ({ input: [said], output }) =>
        (output.from === 'branch') === (said.shape === null && !authored(said) && !said.listed && said.branches),
    },
    theTypeIsOneTheSchemaNames: {
      description: 'A value made for a type is of a type the schema names, and text where it names none',
      condition: ({ input: [said], output }) =>
        output.from === 'type' ? (said.types.length === 0 ? output.type === 'string' : said.types.some((t) => t === output.type)) : true,
    },
    nullOnlyWhereNothingElseIsAllowed: {
      description: 'A nullable field is shown with a value: null is made only where the schema names no other type',
      condition: ({ input: [said], output }) =>
        output.from === 'type' && output.type === 'null' ? said.types.every((t) => t === 'null') : true,
    },
    theFirstTypeNamed: {
      description: 'Of several types, the first named is made, passing over a null written before it',
      condition: ({ input: [said], output }) => {
        const [first] = said.types.filter((t) => t !== 'null');
        return output.from === 'type' && first !== undefined ? output.type === first : true;
      },
    },
  },
});

/** The type of `sampleSourceOf`. */
export type SampleSourceOf = Implementation<typeof sampleSourceSpec>;
