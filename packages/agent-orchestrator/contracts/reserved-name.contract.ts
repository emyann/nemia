/**
 * The code a refused name answers with, where a workflow or an agent is named (agent-orchestrator, src/folder/folder.ts and
 * src/agents/agents.ts): `Reserved` for a name Nemia keeps for herself, which no spelling mends, and `FieldValueInvalid` for one that is
 * no name. Asked only of a name already refused, by `workflowNameRefusal`, `agentsFolderRefusal`, `workflowDirRefusal` or
 * `agentNameRefusal`, whose words stay theirs; so every door that refuses one name answers one code.
 *
 * A workflow is a folder beside `agents/`, `skills/` and `carried/`, so it takes none of their names. An agent is a file of `agents/`,
 * whose README is people's documentation, so it is not named one. A skill has no reserved name: `skillNameRefusal` refuses by spelling
 * alone.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import { AGENTS_FOLDER, CARRIED_FOLDER, isReadme, SKILLS_FOLDER } from '../src/step/step.ts';

/** The code of a refused name: one Nemia keeps, or one that is no name. */
export type NameReason = 'Reserved' | 'FieldValueInvalid';

/** Whether a file is a folder's README, in any case: `isReadme`'s own tests say which are. */
export const readme = assume(isReadme, { pure: true });

/** Whether a name is that of a folder kept beside the workflows. */
const keptBeside = (name: string) => name === AGENTS_FOLDER || name === SKILLS_FOLDER || name === CARRIED_FOLDER;

const workflowNameReasonSpec = spec<(name: string) => NameReason>({
  ensures: {
    keptFoldersReserved: {
      description: 'The names of the folders of agents, of skills and of carried files are reserved',
      condition: ({ input: [name], output }) => !keptBeside(name) || output === 'Reserved',
    },
    othersInvalid: {
      description: 'Any other refused name is no name, never a reserved one',
      condition: ({ input: [name], output }) => keptBeside(name) || output === 'FieldValueInvalid',
    },
  },
});

/** `workflowNameReason`'s type, which `src/folder/folder.ts` takes: the code of a refused workflow's name. */
export type WorkflowNameReason = Implementation<typeof workflowNameReasonSpec>;

const agentNameReasonSpec = spec<(name: string) => NameReason>({
  ensures: {
    readmeReserved: {
      description: "The name of the agents folder's README is reserved",
      condition: ({ input: [name], output }) => !isReadme(name + '.md') || output === 'Reserved',
    },
    othersInvalid: {
      description: 'Any other refused name is no name, never a reserved one',
      condition: ({ input: [name], output }) => isReadme(name + '.md') || output === 'FieldValueInvalid',
    },
  },
});

/** `agentNameReason`'s type, which `src/agents/agents.ts` takes: the code of a refused agent's name. */
export type AgentNameReason = Implementation<typeof agentNameReasonSpec>;
