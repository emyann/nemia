/** A factory's Secrets as a group of the `Api` (`api.ts`). */
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { dryRunQuery, listQuery, objectErrors } from './api-errors.ts';
import { namespaceParams, secretKeyParams, secretParams } from './api-params.ts';
import { Secret, SecretKeyWrite, SecretList, SecretRemoved } from './secret.ts';
import { Table } from './table.ts';

const SecretObject = Secret.annotate({ identifier: 'Secret' });
const SecretListObject = SecretList.annotate({ identifier: 'SecretList' });
const SecretRemovedObject = SecretRemoved.annotate({ identifier: 'SecretRemoved' });

/**
 * A factory's Secrets, in its namespace: read by which keys are set and which are awaited, never a value; a value written by its one key,
 * the key in the path, so that the audit, which keeps a request's path and no body, says which was written and never what.
 */
export class SecretsGroup extends HttpApiGroup.make('secrets').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/secrets', {
    params: namespaceParams,
    query: listQuery,
    success: [SecretListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's Secrets, a page at a time: each that has a key set or that something names, with which keys are set, when and by whom, and which are awaited and by what. It never serves a value. Answers a SecretList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/secrets/:name', {
    params: secretParams,
    success: SecretObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one Secret of a factory by its name: which keys are set, when and by whom, and which are awaited and by what, never a value. NotFound where no key of it is set and nothing names it. Answers the Secret.',
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/secrets/:name', {
    params: secretParams,
    success: SecretRemovedObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Removes a Secret of a factory with every value it holds. What still names a key of it waits until the key is set again. Answers SecretRemoved, naming each.',
  ),
  HttpApiEndpoint.put('setKey', '/api/namespaces/:namespace/secrets/:name/keys/:key', {
    params: secretKeyParams,
    query: { dryRun: dryRunQuery },
    payload: SecretKeyWrite,
    success: SecretObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Sets the value of one key of a Secret, making the Secret or the key where there is none and replacing the value where there is one; what waited for it starts. Refused to an agent's and a step's session, whatever its roles. No answer or refusal repeats the value. With ?dryRun=All every check runs and nothing is written: the answer is the Secret as it stands, or the same refusal.",
  ),
  HttpApiEndpoint.delete('unsetKey', '/api/namespaces/:namespace/secrets/:name/keys/:key', {
    params: secretKeyParams,
    success: SecretObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Removes one key of a Secret and its value; what names it waits until it is set again. NotFound where the key has no value. Refused to an agent's and a step's session, whatever its roles. Answers the Secret as it reads after.",
  ),
) {}
