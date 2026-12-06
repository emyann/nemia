/**
 * A write asked `Prefer: return=minimal` (RFC 7240, `objects`' `RETURN_MINIMAL`): where it answers an object of a kind, the object is
 * answered as a list serves it, each path its kind's `LISTED_WITHOUT` names left out (`asListed`), and the answer says
 * `Preference-Applied: return=minimal`. Without the header, and for a GET, a refusal or an answer that is no object of a kind, the answer
 * is as the handler wrote it.
 */
import { Option, Schema } from 'effect';
import { asListed, prefersMinimal, RETURN_MINIMAL } from 'objects';
import type { Listed } from '../watch/watch.ts';

/** Whether `json` is an object of a kind, which names its `kind` and its `metadata`. */
const isObjectOfKind = (json: unknown) =>
  typeof json === 'object' && json !== null && !Array.isArray(json) && 'kind' in json && 'metadata' in json;

/** `text` read as JSON, or undefined where it is not JSON. */
const jsonOf = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text));

/** `response`, a write's 2xx of JSON, its object of a kind as a list serves it, saying the preference applied; anything else as it is. */
async function minimalOf(response: Response) {
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('json')) return response;
  const text = await response.text();
  const json = jsonOf(text);
  const headers = new Headers(response.headers);
  if (!isObjectOfKind(json)) return new Response(text, { status: response.status, statusText: response.statusText, headers });
  headers.delete('content-length');
  headers.set('preference-applied', RETURN_MINIMAL);
  return new Response(JSON.stringify(asListed(json)), { status: response.status, statusText: response.statusText, headers });
}

/**
 * `handed`, the mount's answer of a request, with a write asked `Prefer: return=minimal` answered as `minimalOf` says.
 * @param handed What answers the request whole.
 */
export const minimalAnswered = (handed: Listed) =>
  (async (c, request = c.req.raw) => {
    const response = await handed(c, request);
    if (request.method === 'GET' || !prefersMinimal(request.headers.get('prefer'))) return response;
    return minimalOf(response);
  }) satisfies Listed;
