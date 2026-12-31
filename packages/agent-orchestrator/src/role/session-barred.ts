/** Which calls no agent's or step's session makes, whatever its roles (`session-barred.contract.ts`). Pure. */
import type { SessionBarred } from '../../contracts/session-barred.contract.ts';

/**
 * Whether the call is one no agent's or step's session makes: a write of a Secret, or of a key of one. `callJudged` asks it before it
 * reads a role or an access mode.
 * @param request What is asked: its verb, resource, sub-resource and factory.
 * @param caller Who asks, and what its token was minted for.
 */
export const sessionBarred: SessionBarred = (request, caller) =>
  request.resource === 'secrets' &&
  request.verb !== 'get' &&
  request.verb !== 'list' &&
  request.verb !== 'watch' &&
  caller.kind === 'subject' &&
  (caller.holds === 'agent' || caller.holds === 'step');
