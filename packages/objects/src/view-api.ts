/**
 * What a view is written with and how it reads. The view catalog (`GET /api/view-catalog`): the parts a closeout's or a gate's view is
 * written with, and the shapes a field of an output schema may name by `x-shape`, each with the part it is drawn by; it is Nemia's own,
 * the same for every caller, and is not the public catalog of packages (`/api/catalogs`, catalog.ts). And a view previewed before any run
 * (`POST /api/view-previews`): what is wrong with a schema, a view and a sample output, or the view filled as a closeout or a gate serves
 * it. Neither says anything of the store. Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { BadRequest, InternalError, Invalid } from './api-errors.ts';
import { GateBudgets, GateChanges, GateFiles, StepArtifact } from './run-step.ts';
import { AskedQuestions, CloseoutView } from './run-tries.ts';
import { StepAsk } from './step-ask.ts';
import { FIELD_SHAPES } from './words.ts';
import { PREVIEW_REASONS, VIEW_PARTS } from './words-view.ts';

/** What `GET /api/view-catalog` answers: every part and every shape. */
export const ViewCatalog = Schema.Struct({
  parts: Schema.Array(
    Schema.Struct({
      part: Schema.Literals(VIEW_PARTS).annotate({
        description: 'The name of the part, which an element of a view gives as its type where written is true.',
      }),
      said: Schema.String.annotate({ description: 'What the part is for.' }),
      written: Schema.Boolean.annotate({
        description:
          'Whether a view may write an element of the part. False for a part Nemia alone draws, from a field of a shape: a view that writes one is refused, and places the field by listing field:<name> among the children of a Stack or a Group.',
      }),
      holds: Schema.Boolean.annotate({ description: 'Whether the part holds other elements, named in its children.' }),
      props: Schema.Record(Schema.String, Schema.Unknown).annotate({
        description:
          'The props the part takes, as a JSON Schema object. An element a view writes gives each as a value, or binds it to a field of the output with { "$state": "/output/<field>" }.',
      }),
    }),
  ).annotate({ description: 'Every part a view is drawn with: those a view may write, and those Nemia alone draws.' }),
  shapes: Schema.Array(
    Schema.Struct({
      shape: Schema.Literals(FIELD_SHAPES).annotate({
        description: 'The name of the shape, which a field of an output schema gives as its x-shape.',
      }),
      said: Schema.String.annotate({ description: 'What a field of the shape holds.' }),
      part: Schema.Literals(VIEW_PARTS).annotate({
        description:
          'The part a field of the shape is drawn by, where a view lists field:<name> among the children of a Stack or a Group; one that holds something else is drawn as its JSON.',
      }),
      schema: Schema.Record(Schema.String, Schema.Unknown).annotate({
        description: 'The JSON Schema the shape stands for, which a value of the field has to match.',
      }),
    }),
  ).annotate({ description: 'Every shape a field of an output schema may name.' }),
}).annotate({
  identifier: 'ViewCatalog',
  description: "The parts a closeout's or a gate's view is written with, and the shapes a field of an output schema may name.",
});
export type ViewCatalog = typeof ViewCatalog.Type;

/** A JSON object whose keys its author decides. */
const Json = Schema.Record(Schema.String, Schema.Unknown);

/** What `POST /api/view-previews` takes: an output schema, a view of it or none, what the view is drawn for, and a sample or none. */
export const ViewPreviewAsked = Schema.Struct({
  schema: Json.annotate({
    description:
      "The output schema, a JSON Schema object as a step's output file holds it, its x-shape fields unexpanded. At most 32,768 characters as JSON.",
  }),
  view: Schema.optionalKey(
    Json.annotate({
      description:
        "The view, a json-render spec: its root and its elements by key. At most 32,768 characters as JSON. Absent for Nemia's default view.",
    }),
  ),
  use: Schema.Literals(['closeout', 'gate']).annotate({
    description: "What the view is drawn for: a closeout read whole, or the step's gate, where a person decides.",
  }),
  output: Schema.optionalKey(
    Json.annotate({
      description:
        'A sample output: a value for each field of the schema, by its name. At most 65,536 characters as JSON. Absent for one made from the schema.',
    }),
  ),
}).annotate({ identifier: 'ViewPreviewAsked', description: 'A view to preview, with the output schema it is of.' });
export type ViewPreviewAsked = typeof ViewPreviewAsked.Type;

/** What a view read in a preview: the sample, and what its shaped fields say with no run behind them. */
const PreviewData = Schema.Struct({
  output: Json.annotate({ description: 'The output the view is filled with: the sample sent, or the one made.' }),
  questions: Schema.Record(Schema.String, AskedQuestions).annotate({ description: 'The questions the sample asks, by field.' }),
  titles: Schema.Record(Schema.String, Schema.String).annotate({
    description: 'The title the schema gives each field of questions, by field; one given none is left out.',
  }),
  budgets: Schema.NullOr(GateBudgets).annotate({
    description:
      "At a gate, the budgets the sample proposes, with nothing spent and nothing measured; null where it proposes none, and in a closeout's view.",
  }),
  changes: Schema.NullOr(GateChanges).annotate({
    description:
      "At a gate, the changes the sample lists, none of them judged, their node empty; null where it lists none, and in a closeout's view.",
  }),
  asks: Schema.Array(StepAsk).annotate({
    description: 'What the sample asks of a person, each open; a wait names what it is on and says nothing of where that stands.',
  }),
  files: Schema.Array(StepArtifact).annotate({ description: 'The files the step handed on: always empty, since no step ran.' }),
  owed: Schema.NullOr(GateFiles).annotate({ description: 'The files the gate asks a yes for: always null, since no branch changed any.' }),
});

/** What `POST /api/view-previews` answers: what is wrong, or the view filled. */
export const ViewPreview = Schema.Struct({
  refusals: Schema.Array(
    Schema.Struct({
      of: Schema.Literals(['schema', 'view', 'output']).annotate({ description: 'What is refused: the schema, the view or the output.' }),
      node: Schema.NullOr(Schema.String).annotate({
        description:
          "Where: the place in the schema (a field, or a path under one), the key of the view's node, or a JSON Pointer into the output; null for the whole.",
      }),
      reason: Schema.Literals(PREVIEW_REASONS).annotate({
        description:
          "Why, in a word. Invalid is what a save or a run refuses too. TooLong, the part is past its size: a save refuses a view this long too, and checks no such size of the schema or the output. Each other is the preview's own, which a save does not check: TooDeep, the part is past its nesting; Timeout and OutOfMemory, the check of the output was stopped; Uncheckable, the schema cannot be checked with; Unsampled, the value made for a field is not one its schema takes; Undrawable, the output holds more than one view draws.",
      }),
      message: Schema.String.annotate({ description: 'What is wrong, and what to do.' }),
    }),
  ).annotate({ description: 'Everything refused; empty where the view is drawn.' }),
  drawn: Schema.NullOr(
    Schema.Struct({
      view: CloseoutView.annotate({
        description: "The view as a real closeout or gate would serve it: the one sent, or Nemia's default, which its source says.",
      }),
      sample: Schema.Literals(['given', 'made']).annotate({
        description: 'Whether the output it is filled with was sent, or made from the schema.',
      }),
      plain: Schema.Struct({
        state: Schema.Literals(['open', 'settled']).annotate({
          description: "How what it draws stands: open at a gate, which waits on a person; settled in a closeout's view.",
        }),
        data: PreviewData.annotate({ description: 'What the parts of the view read; no run and no step, since there is none.' }),
      }).annotate({ description: 'All a surface needs beside the view to draw it whole.' }),
    }),
  ).annotate({ description: 'The view filled; null where anything is refused.' }),
}).annotate({ identifier: 'ViewPreview', description: 'A view seen before any run: what is refused of it, or the view filled.' });
export type ViewPreview = typeof ViewPreview.Type;

/** The views' calls: the read of the catalog, open to every caller, which takes nothing; and the preview of a view, which writes none. */
export class ViewsGroup extends HttpApiGroup.make('views').add(
  HttpApiEndpoint.get('catalog', '/api/view-catalog', { success: ViewCatalog, error: [InternalError] }).annotate(
    OpenApi.Description,
    'Lists the parts a view is written with, each with its purpose, whether a view may write it or Nemia alone draws it, and its props as JSON Schema, and the shapes an output schema may name by x-shape, each with its schema and the part that draws it. It takes nothing and answers every caller the same. Answers ViewCatalog.',
  ),
  HttpApiEndpoint.post('preview', '/api/view-previews', {
    payload: ViewPreviewAsked,
    success: ViewPreview,
    error: [BadRequest, Invalid, InternalError],
  }).annotate(
    OpenApi.Description,
    "Fills a view before any run exists, from an output schema, a view or none for Nemia's default, and a sample output or none for one made from the schema: answers what is refused, each with its place and its fix, or the view as a closeout or a gate would serve it. Nothing is written or kept. A refusal is a normal answer, a 200. It takes a schema and a view of at most 32,768 characters each and an output of at most 65,536, each nested at most 200 levels, and stops checking the output after 3 seconds or 128 MB; two are checked at once. It has no run, so files are empty, nothing is spent or measured, changes are not judged and a wait says only what it names; of a gate, it assumes a step after it that applies its changes, and that each step a budget names comes after it. Answers ViewPreview.",
  ),
) {}
