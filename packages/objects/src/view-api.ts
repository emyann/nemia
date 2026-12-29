/**
 * The view catalog (`GET /api/view-catalog`): the parts a closeout's or a gate's view is written with, and the shapes a field of an
 * output schema may name by `x-shape`, each with the part it is drawn by. It is Nemia's own, the same for every caller, and says nothing
 * of the store; it is not the public catalog of packages (`/api/catalogs`, catalog.ts). Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { InternalError } from './api-errors.ts';
import { FIELD_SHAPES } from './words.ts';
import { VIEW_PARTS } from './words-view.ts';

/** What `GET /api/view-catalog` answers: every part and every shape. */
export const ViewCatalog = Schema.Struct({
  parts: Schema.Array(
    Schema.Struct({
      part: Schema.Literals(VIEW_PARTS).annotate({ description: 'The name of the part, which an element of a view gives as its type.' }),
      said: Schema.String.annotate({ description: 'What the part is for.' }),
      holds: Schema.Boolean.annotate({ description: 'Whether the part holds other elements, named in its children.' }),
      props: Schema.Record(Schema.String, Schema.Unknown).annotate({
        description:
          'The props the part takes, as a JSON Schema object. A view may write each as a value, or bind it to a field of the output with { "$state": "/output/<field>" }.',
      }),
    }),
  ).annotate({ description: 'Every part a view may name.' }),
  shapes: Schema.Array(
    Schema.Struct({
      shape: Schema.Literals(FIELD_SHAPES).annotate({
        description: 'The name of the shape, which a field of an output schema gives as its x-shape.',
      }),
      said: Schema.String.annotate({ description: 'What a field of the shape holds.' }),
      part: Schema.Literals(VIEW_PARTS).annotate({
        description: 'The part a field of the shape is drawn by; one that holds something else is drawn as its JSON.',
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

/** The read of the view catalog, open to every caller. It takes nothing: no key of a query, no body. */
export class ViewsGroup extends HttpApiGroup.make('views').add(
  HttpApiEndpoint.get('catalog', '/api/view-catalog', { success: ViewCatalog, error: [InternalError] }).annotate(
    OpenApi.Description,
    'Lists the parts a view is written with, each with its purpose and its props as JSON Schema, and the shapes an output schema may name by x-shape, each with its schema and the part that draws it. It takes nothing and answers every caller the same. Answers ViewCatalog.',
  ),
) {}
