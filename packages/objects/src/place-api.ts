/**
 * The places' group (`PlacesGroup`), added to the one `Api` (`api.ts`): the places Nemia builds in, which no namespace holds, listed and
 * read. Read only: a place is code Nemia ships.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { listQuery, objectErrors } from './api-errors.ts';
import { Place, PlaceList } from './place.ts';
import { Table } from './table.ts';

const PlaceObject = Place.annotate({ identifier: 'Place' });
const PlaceListObject = PlaceList.annotate({ identifier: 'PlaceList' });

/** The places Nemia builds in, which no namespace holds. */
export class PlacesGroup extends HttpApiGroup.make('places').add(
  HttpApiEndpoint.get('listAll', '/api/places', { query: listQuery, success: [PlaceListObject, Table], error: objectErrors }).annotate(
    OpenApi.Description,
    "Lists the places Nemia builds in, where a run's steps keep their work, a page at a time, each with the factories that use it. Answers a PlaceList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/places/:name', {
    params: { name: Schema.String.annotate({ description: "The place's name." }) },
    success: PlaceObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one place by its name: what it is for, its origin and the factories that use it. Answers the Place, or NotFound where Nemia has none of that name.',
  ),
) {}
