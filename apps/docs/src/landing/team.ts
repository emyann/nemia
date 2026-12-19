/**
 * The agents the home page presents: the team of the template Nemia ships. Who holds each role is read from the template at build, so the
 * page follows it; what each does in one line is written here, by role.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The template's agents, from the repository's root. */
const AGENTS = 'packages/templates/sdlc/agents';

/** Each role presented, in the order the work passes through them: what it does, and its card's hue and turn (`CONTROLS`). */
const ROLES = [
  { role: 'Product engineer', text: 'Interviews you about a loose idea until someone can build from it.', hue: 330, turn: 50 },
  { role: 'Software architect', text: 'Turns the idea into a plan: the approach, the tests, the risks.', hue: 200, turn: 50 },
  { role: 'Lead software engineer', text: 'Builds the change, with the tests that prove it.', hue: 145, turn: 50 },
  { role: 'Code reviewer', text: 'Reads the change as a second engineer would, and sends it back if it should.', hue: 40, turn: -25 },
] as const;

/**
 * The team, each role with the name of the agent that holds it. Throws, naming the role, where the template has none.
 * @param root The repository's root, where the template is.
 */
export const teamOf = (root: string) => {
  const folder = path.join(root, AGENTS);
  const held = new Map(
    fs.readdirSync(folder).map((name) => {
      const text = fs.readFileSync(path.join(folder, name, 'agent.yaml'), 'utf8');
      return [/^ {2}role: (.+)$/m.exec(text)?.[1], name];
    }),
  );
  return ROLES.map((each) => {
    const name = held.get(each.role);
    if (!name)
      throw new Error(`no agent of ${AGENTS} is a ${each.role}: write its new role in apps/docs/src/landing/team.ts`, { cause: each });
    return { name, ...each };
  });
};
