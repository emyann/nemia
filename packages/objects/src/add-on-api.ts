/**
 * The add-ons' group (`AddOnsGroup`), added to the one `Api` (`api.ts`): the add-ons Nemia builds in, which no namespace holds, listed
 * and read, each with its picture. Read only: attaching one stays a factory's action.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { listQuery, objectErrors } from './api-errors.ts';
import { AddOn, AddOnList } from './add-on.ts';
import { ServedFile } from './served-file.ts';
import { Table } from './table.ts';

/** An add-on, by its name. */
const addOnParams = { name: Schema.String.annotate({ description: "The add-on's name." }) };

const AddOnObject = AddOn.annotate({ identifier: 'AddOn' });
const AddOnListObject = AddOnList.annotate({ identifier: 'AddOnList' });

/** The add-ons Nemia builds in, which no namespace holds. */
export class AddOnsGroup extends HttpApiGroup.make('addOns').add(
  HttpApiEndpoint.get('listAll', '/api/addons', { query: listQuery, success: [AddOnListObject, Table], error: objectErrors }).annotate(
    OpenApi.Description,
    'Lists the add-ons Nemia builds in, which no namespace holds, a page at a time. Answers an AddOnList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/addons/:name', { params: addOnParams, success: AddOnObject, error: objectErrors }).annotate(
    OpenApi.Description,
    "Reads one of Nemia's add-ons by its name: its manifest's spec, the workflows, agents, skills and programs it brings, and what stops it being read. Answers the AddOn.",
  ),
  HttpApiEndpoint.get('icon', '/api/addons/:name/icon', { params: addOnParams, success: ServedFile, error: objectErrors }).annotate(
    OpenApi.Description,
    "Reads the picture one of Nemia's add-ons is drawn by, an SVG or a PNG of at most 64 KiB, as its bytes, served so that nothing in it runs. Refused NotFound where the add-on names none, or one that is refused.",
  ),
) {}
