/**
 * Which sessions a skill of a factory's library is offered to (`skillReachOf`), and the names a session is offered once the factory has
 * turned some skills off (`offeredNamesOf`) (`contracts/skill-reach.contract.ts`). A skill turned off is offered to no session: what a
 * step or its agent names rides its own plugin, which neither function reads.
 */
import type { OfferedNamesOf, SkillReachOf } from '../../contracts/skill-reach.contract.ts';

/**
 * Which sessions a skill is offered to: none where the factory turned it off, a volume's skills where its switch is on (every run for a
 * shared volume's, the runs in its repository for a repository's and its dependencies'), every run for the home's, and none for the
 * factory's tree's, the library's and Nemia's own, which are named.
 * @param skill Where the skill is held, its volume's switch and whether the factory turned it off.
 */
export const skillReachOf: SkillReachOf = (skill) => {
  if (skill.off) return 'named';
  switch (skill.heldIn) {
    case 'home':
      return 'every-run';
    case 'shared':
      return skill.switchedOn ? 'every-run' : 'named';
    case 'repository':
    case 'dependency':
      return skill.switchedOn ? 'its-repository' : 'named';
    case 'factory':
    case 'library':
    case 'builtin':
      return 'named';
  }
};

/**
 * The names a session is offered: those the offered folders list, once each, without any the factory turned off.
 * @param names The names the offered folders list.
 * @param off The names the factory turned off.
 */
export const offeredNamesOf: OfferedNamesOf = (names, off) => [...new Set(names)].filter((name) => !off.includes(name));
