/**
 * The catalogs' group (`CatalogsGroup`), added to the one `Api` (`api.ts`): the repositories Nemia reads for items, each listed, read,
 * added, its trust label written, read again and removed. Reads are open to any caller; every write is the person's alone.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { Conflict, dryRunQuery, InternalError, Forbidden, Invalid, listQuery, NotFound, Unauthorized } from './api-errors.ts';
import { Catalog, CatalogAdd, CatalogList, CatalogWrite } from './catalog.ts';
import { PluginInstall, PluginInstalled, PluginUpdate, PluginUpdated } from './plugin.ts';
import { Table } from './table.ts';

/** A catalog, by its name. */
const catalogParams = { name: Schema.String.annotate({ description: "The catalog's name, unique store-wide." }) };

/** A plugin of a catalog, by the catalog's name and its own. */
const pluginParams = { ...catalogParams, plugin: Schema.String.annotate({ description: "The plugin's name in the catalog." }) };

/** What the group refuses with. */
const catalogErrors = [NotFound, Conflict, Invalid, Forbidden, Unauthorized, InternalError];

const CatalogObject = Catalog.annotate({ identifier: 'Catalog' });
const CatalogListObject = CatalogList.annotate({ identifier: 'CatalogList' });
/** What an add answers: a 201 of the catalog made, as a skill's install does. */
const CatalogMade = Catalog.pipe(Schema.annotate({ httpApiStatus: 201 }));
/** What a plugin install answers: a 201 of what it wrote. */
const PluginMade = PluginInstalled.pipe(Schema.annotate({ httpApiStatus: 201 }));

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
    "Adds a catalog by the person alone: fetches the repository's commit, reads it as a plugin marketplace or a skill repository and keeps its items. Refused where it is neither, or where the name or the repository is held, and, where it is added as official or trusted, to a caller who does not hold unvouched-code store-wide (Forbidden, reason Ungranted). Answers 201 with the Catalog.",
  ),
  HttpApiEndpoint.put('put', '/api/catalogs/:name', {
    params: catalogParams,
    query: { dryRun: dryRunQuery },
    payload: CatalogWrite,
    success: CatalogObject,
    error: catalogErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a catalog's trust label by the person alone, at the resourceVersion it was read at; its source and ref are changed by removing the catalog and adding it again. A label raised to official or trusted is refused to a caller who does not hold unvouched-code store-wide (Forbidden, reason Ungranted). With ?dryRun=All every check runs and nothing is written: the answer is the Catalog as it would be. Answers the Catalog as it is now.",
  ),
  HttpApiEndpoint.post('update', '/api/catalogs/:name/update', {
    params: catalogParams,
    success: CatalogObject,
    error: catalogErrors,
  }).annotate(
    OpenApi.Description,
    "Reads the catalog's repository again at the tip of its ref, by the person alone, keeping its trust label. Answers the Catalog.",
  ),
  HttpApiEndpoint.post('install', '/api/catalogs/:name/install', {
    params: catalogParams,
    payload: PluginInstall,
    success: PluginMade,
    error: catalogErrors,
  }).annotate(
    OpenApi.Description,
    'Installs a plugin of a marketplace catalog into the library, by the person alone: its skills and the MCP servers the library takes, remote ones and those that are an npm package, each pinned with its origin. A package the plugin names no exact version of is recorded at the version npm gives now, and the install is refused where npm does not answer. The environment of a server is recorded as written. Its hooks, commands, agents, language servers and every other part are left out, each named with its reason. Refused where a name is held, and nothing is written. Answers 201 with what was installed and what was left out.',
  ),
  HttpApiEndpoint.post('updatePlugin', '/api/catalogs/:name/plugins/:plugin/update', {
    params: pluginParams,
    payload: PluginUpdate,
    success: PluginUpdated,
    error: catalogErrors,
  }).annotate(
    OpenApi.Description,
    "Updates an installed plugin to the commit its catalog holds now, by the person alone, and answers each part's change; with dryRun it writes nothing. Refused with a 409 where a part was edited in the library, unless discardEdits is set, or a name the plugin now brings is held.",
  ),
  HttpApiEndpoint.delete('delete', '/api/catalogs/:name', { params: catalogParams, success: CatalogObject, error: catalogErrors }).annotate(
    OpenApi.Description,
    'Removes a catalog, by the person alone; skills installed from it stay installed. Answers the Catalog it removed.',
  ),
) {}
