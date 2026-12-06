/**
 * Who a caller is, as Kubernetes' SelfSubjectReview answers it (`reviewOf`): a user is its name, an agent is
 * `system:<what its token was minted for>:<its factory, or store>:<its name>`, and every caller is in `system:authenticated`.
 */
import type { SelfSubjectReview } from 'objects';
import type { ProposalCaller } from '../caller/caller.ts';

/**
 * The review a caller is: its name, and its groups.
 * @param caller Who calls, as the request's token says.
 */
export const reviewOf = (caller: ProposalCaller) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'SelfSubjectReview',
    status: {
      userInfo: {
        username: caller.kind === 'user' ? caller.name : `system:${caller.holds ?? 'agent'}:${caller.factory ?? 'store'}:${caller.agent}`,
        groups: ['system:authenticated'],
      },
    },
  }) satisfies SelfSubjectReview;
