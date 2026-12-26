/**
 * The call a caller asks whether it may do (`reviewedCallOf`): the words of each endpoint of the `Api`, with a name and a factory where its
 * path takes them, are judged as the endpoint itself is. The table is finite and walked whole, so an endpoint added later whose words name
 * another's judgement is refused here.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { ProposalCaller } from 'agent-orchestrator';
import { REQUEST_ATTRIBUTES, type ApiEndpointName } from 'objects';
import { callKept } from './entry.ts';
import { grantRequestOf } from './grant.ts';
import { ASKED_ENDPOINTS, type AskedEndpoint, reviewedCallOf } from './reviewed.ts';

const CALLER: ProposalCaller = { kind: 'user', name: 'sam' };

/** The endpoints of `endpoints` whose own words are not judged as they are. */
const misjudged = (endpoints: readonly AskedEndpoint[]) =>
  endpoints
    .filter(({ endpoint, takes, method }) => {
      const { verb, resource, subresource } = REQUEST_ATTRIBUTES[endpoint as ApiEndpointName];
      const named = takes.includes('name') || takes.includes('runId');
      const params = Object.fromEntries(takes.map((key) => [key, key === 'namespace' ? 'acme' : 'one']));
      const own = {
        request: grantRequestOf(endpoint, params, {}, CALLER)?.request,
        held: callKept(endpoint, { method }),
        everywhere: false,
      };
      const asked = {
        verb,
        resource,
        ...(subresource === null ? {} : { subresource }),
        ...(named ? { name: 'one' } : {}),
        ...(takes.includes('namespace') ? { namespace: 'acme' } : {}),
      };
      return JSON.stringify(reviewedCallOf(asked, CALLER, endpoints)) !== JSON.stringify(own);
    })
    .map(({ endpoint }) => endpoint);

test('each endpoint’s own words are judged as the endpoint is', () => {
  assert.ok(ASKED_ENDPOINTS.length > 100);
  assert.deepEqual(misjudged(ASKED_ENDPOINTS), []);
});

test('REFUSED: a table where two endpoints of the same words are judged apart', () => {
  const planted = ASKED_ENDPOINTS.map((one) => (one.endpoint === 'agents.replaceLibrary' ? { ...one, takes: ['namespace', 'name'] } : one));
  assert.notDeepEqual(misjudged(planted), []);
});

test('a watch is judged as a watch of the list, and an empty name or factory as none', () => {
  const watched = reviewedCallOf({ verb: 'watch', resource: 'runs', namespace: 'acme' }, CALLER);
  assert.deepEqual([watched?.request.verb, watched?.request.factory, watched?.held], ['watch', 'acme', false]);
  const empty = reviewedCallOf({ verb: 'list', resource: 'runs', name: '', namespace: '' }, CALLER);
  assert.deepEqual([empty?.request.name, empty?.request.factory], [null, null]);
});
