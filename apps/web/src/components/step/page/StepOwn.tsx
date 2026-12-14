import { Body } from '@/components/ui/ds';
import type { WorkflowStepPage } from 'objects';
import type { PagePlace } from '@/lib/api/workflows';
import { SOURCE_BADGES } from '@/lib/skills';
import { SkillLink } from '../../agent/AgentParts';
import { Note, Pane } from './Pane';

/** One skill as a step's page serves it, with where it is found. */
type FoundSkill = WorkflowStepPage['shares']['step']['skills'][number];

/**
 * Skills, each linked to its page where the api found it, else its name beside the folder it was found in.
 * @param props.skills The skills to list.
 * @param props.place The factory and repository the links lead into.
 */
export function SkillList({ skills, place }: { skills: readonly FoundSkill[]; place: PagePlace }) {
  return (
    <ul className="space-y-1.5">
      {skills.map((skill) => (
        <Body size="medium" component="li" key={skill.name} data-skill={skill.name} className="flex flex-wrap items-baseline gap-x-2">
          {skill.from ? (
            <SkillLink from={skill.from} name={skill.name} place={place} />
          ) : (
            <span className="font-mono" title={skill.foundIn ?? undefined} data-skill-found-in={skill.foundIn ?? undefined}>
              {skill.name}
              {skill.foundIn && <span className="text-on-surface-variant"> · {SOURCE_BADGES.repo}</span>}
            </span>
          )}
          {skill.description && <Note className="min-w-0">{skill.description}</Note>}
        </Body>
      ))}
    </ul>
  );
}

/**
 * The skills the step's own file adds, and nothing of its agent's, which the Agent tab says.
 * @param props.skills The step's own skills.
 * @param props.place The factory and repository the links lead into.
 */
export function StepSkills({ skills, place }: { skills: readonly FoundSkill[]; place: PagePlace }) {
  return (
    <Pane title="Skills" note="The skills this step's own file adds. Its agent's are on the Agent tab.">
      {skills.length === 0 ? (
        <Body size="medium" colorRole="on-surface-variant">
          Its file adds none.
        </Body>
      ) : (
        <SkillList skills={skills} place={place} />
      )}
    </Pane>
  );
}

/**
 * MCP servers, each by name in a box of its own.
 * @param props.servers The server names.
 */
export function ServerList({ servers }: { servers: readonly string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {servers.map((server) => (
        <Body size="medium" component="li" key={server} data-mcp={server} className="border border-outline-variant px-2 py-0.5 font-mono">
          {server}
        </Body>
      ))}
    </ul>
  );
}

/**
 * The MCP servers the step's own file loads, and nothing of its agent's.
 * @param props.servers The server names.
 */
export function StepMcp({ servers }: { servers: readonly string[] }) {
  return (
    <Pane title="MCP" note="The servers this step's own file loads. Its agent's are on the Agent tab.">
      {servers.length === 0 ? (
        <Body size="medium" colorRole="on-surface-variant">
          Its file loads none.
        </Body>
      ) : (
        <ServerList servers={servers} />
      )}
    </Pane>
  );
}
