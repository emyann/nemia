/**
 * The factory a shared program acts in as it makes a request (agent-orchestrator, src/program/acts.ts, `programActsIn`). Its one token
 * names no factory: the factories it serves are read off the controller's record at each request, and a request that acts in one of them
 * is made as that factory's own program, so its RoleBindings, its `writes:`, its `states:` and its duties are judged there and nowhere
 * else, as a Kubernetes controller's one ServiceAccount is bound namespace by namespace. A request that acts in any other factory, or in
 * none, is made as a program of no factory, which no RoleBinding holds (`role-grant.contract.ts`). Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const programActsInSpec = spec<(serves: readonly string[], asked: string | null) => string | null>({
  ensures: {
    asTheFactorysOwnWhereItServes: {
      description: 'A request that acts in a factory the program serves is made as that factory’s own program',
      condition: ({ input: [serves, asked], output }) => asked === null || !serves.includes(asked) || output === asked,
    },
    asNoFactorysElsewhere: {
      description: 'A request that acts in a factory the program does not serve, or in none, is made as no factory’s program',
      condition: ({ input: [serves, asked], output }) => (asked !== null && serves.includes(asked)) || output === null,
    },
  },
});

/** `programActsIn`'s type, which `src/program/acts.ts` takes. */
export type ProgramActsIn = Implementation<typeof programActsInSpec>;
