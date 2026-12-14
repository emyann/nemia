/**
 * Whose a step's session's list is, the agent's or the step's (agent-orchestrator, src/workflow/shares.ts, `shareOf`): one of the lists a
 * session runs with — its allow rules, its deny rules, its skills, its MCP servers — cut into the agent's share, as the agent's own file
 * gives it, and the step's share, what the step's own file writes over it. The step's page serves the two apart, so a person reads what
 * the step itself sets without the agent's lines mixed in, and the agent's apart on its tab.
 *
 * A step's line either adds to its agent's (deny rules, skills, MCP servers: the session runs with the agent's and then the step's) or
 * replaces it (allow rules: a step's `allowedTools:` is the whole list its session runs with, narrowing its agent's). A step with no agent
 * has no agent's share: every line it runs with is its own. A caller gives each list with each line once.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One list a session runs with, as the resolved step carries it: the list itself (`resolved`), whether the step's own file writes its key
 * (`ownWrites`), the agent's own list as its file gives it (`agent`, null for a step with no agent), and whether the step's line adds to
 * its agent's (`adds`) rather than replacing it.
 */
export type ShareRead = {
  readonly resolved: readonly string[];
  readonly ownWrites: boolean;
  readonly agent: readonly string[] | null;
  readonly adds: boolean;
};

/** One list cut in two: the agent's share (null for a step with no agent) and the step's own. */
export type Shares = { readonly agent: readonly string[] | null; readonly step: readonly string[] };

const sameItems = (a: readonly string[], b: readonly string[]) => a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));

const shareSpec = spec<(read: ShareRead) => Shares>({
  requires: ({ input: [read] }) => read.resolved.every((x, i) => !read.resolved.slice(0, i).includes(x)),
  ensures: {
    noAgentNoAgentsShare: {
      description: 'A step with no agent has no agent share, and a step with an agent has one',
      condition: ({ input: [read], output }) => (output.agent === null) === (read.agent === null),
    },
    noAgentEverythingIsTheSteps: {
      description: 'A step with no agent owns every line its session runs with',
      condition: ({ input: [read], output }) => read.agent !== null || sameItems(output.step, read.resolved),
    },
    theAgentsShareIsItsFile: {
      description: "The agent's share is what the agent's own file gives, whatever the step writes",
      condition: ({ input: [read], output }) => read.agent === null || (output.agent !== null && sameItems(output.agent, read.agent)),
    },
    noLineNoStepShare: {
      description: 'A step with an agent whose own file writes no line of the key has no share of it',
      condition: ({ input: [read], output }) => read.agent === null || read.ownWrites || output.step.length === 0,
    },
    anAddedLineIsWhatTheAgentLacks: {
      description:
        "Where the step's line adds to its agent's, the step's share is the lines the session runs with that the agent does not give",
      condition: ({ input: [read], output }) =>
        read.agent === null ||
        !read.ownWrites ||
        !read.adds ||
        sameItems(
          output.step,
          read.resolved.filter((x) => !(read.agent ?? []).includes(x)),
        ),
    },
    aReplacingLineIsTheStepsWhole: {
      description: "Where the step's line replaces its agent's, the step's share is the whole list the session runs with",
      condition: ({ input: [read], output }) =>
        read.agent === null || !read.ownWrites || read.adds || sameItems(output.step, read.resolved),
    },
    eachLineOnce: {
      description: "No line is in the step's share twice",
      condition: ({ output }) => output.step.every((x, i) => !output.step.slice(0, i).includes(x)),
    },
  },
});

/** The function's type, which `src/workflow/shares.ts` takes: it then imports nothing of tsverify. */
export type ShareOf = Implementation<typeof shareSpec>;
