/**
 * The catalogs' group (`CatalogsGroup`), added to the one `Api` (`api.ts`): the repositories Nemia reads for items, each listed, read,
 * added, its trust label written, read again and removed. Reads are open to any caller; every write is the person's alone.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { Conflict, Failed, Forbidden, Invalid, listQuery, Missing, Unauthorized } from './api-errors.ts';
import { Catalog, CatalogAdd, CatalogList, CatalogWrite } from './catalog.ts';
import { Table } from './table.ts';

/** A catalog, by its name. */
const catalogParams = { name: Schema.String.annotate({ description: "The catalog's name, unique store-wide." }) };

/** What the group refuses with. */
const catalogErrors = [Missing, Conflict, Invalid, Forbidden, Unauthorized, Failed];

const CatalogObject = Catalog.annotate({ identifier: 'Catalog' });
const CatalogListObject = CatalogList.annotate({ identifier: 'CatalogList' });
/** What an add answers: a 201 of the catalog made, as a skill's install does. */
const CatalogMade = CatalogObject.pipe(Schema.annotate({ httpApiStatus: 201 }));

/** The store's catalogs, which no namespace holds. */
export class CatalogsGroup extends HttpApiGroup.make('catalogs').add(
  HttpApiEndpoint.get('listAll', '/api/catalogs', { query: listQuery, success: [CatalogListObject, Table], error: catalogErrors }).annotate(
    OpenApi.Description,
    'Lists the catalogs with their trust labels and items as last read, a page at a time, read by anyone. Answers a CatalogList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/catalogs/:name', { params: catalogParams, success: CatalogObject, error: catalogErrors }).annotate(
    OpenApi.Description,
    'Reads one catalog by its name: its source, trust label and the items of the commit last read. Reads no repository. Answers the Catalog.',
  ),
  HttpApiEndpoint.post('add', '/api/catalogs', { payload: CatalogAdd, success: CatalogMade, error: catalogErrors }).annotate(
    OpenApi.Description,
    "Adds a catalog by the person alone: fetches the repository's commit, reads it as a plugin marketplace or a skill repository and keeps its items. Refused where it is neither, or where the name or the repository is held. Answers 201 with the Catalog.",
  ),
  HttpApiEndpoint.put('put', '/api/catalogs/:name', {
    params: catalogParams,
    payload: CatalogWrite,
    success: CatalogObject,
    error: catalogErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a catalog's trust label by the person alone, at the resourceVersion it was read at; its source and ref are changed by removing the catalog and adding it again. Answers the Catalog as it is now.",
  ),
  HttpApiEndpoint.post('update', '/api/catalogs/:name/update', {
    params: catalogParams,
    success: CatalogObject,
    error: catalogErrors,
  }).annotate(
    OpenApi.Description,
    "Reads the catalog's repository again at the tip of its ref, by the person alone, keeping its trust label. Answers the Catalog.",
  ),
  HttpApiEndpoint.delete('delete', '/api/catalogs/:name', { params: catalogParams, success: CatalogObject, error: catalogErrors }).annotate(
    OpenApi.Description,
    'Removes a catalog, by the person alone; skills installed from it stay installed. Answers the Catalog it removed.',
  ),
) {}
