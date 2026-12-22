/**
 * What a factory's Skills page offers for one agent or step beside a skill (apps/web, src/lib/skills.ts, `skillGiveOf`): the agents and the
 * steps of the factory are listed in the skill's Give sheet, each with one press.
 *
 * A factory's own agent or step (origin `factory`) is given the skill there, or has it taken back: the `skills:` line of its file is saved
 * in the factory, as an approved proposal. An agent or a workflow of your library reaches every factory that uses it, so it is changed on
 * its own page, which the sheet links. A repository's is changed by a commit there, and Nemia's own never: neither has a press.
 * Whether a save is approved at once is the api's to say, read at the press (`editPress`, step-edit.contract.ts). Pure.
 */
import { spec, type Implementation } from '@emyann/tsverify';
import type { DefinitionOrigin } from 'objects';

/** An agent or a step as the sheet reads it: where its file is read from, and whether its own `skills:` line names the skill. */
export type SkillHolder = {
  readonly origin: DefinitionOrigin;
  readonly named: boolean;
};

/** What the sheet offers for it: to give the skill, to take it back, a link to its page, or nothing to press. */
export type SkillGive = 'give' | 'take-back' | 'page' | 'none';

const skillGiveSpec = spec<(holder: SkillHolder) => SkillGive>({
  ensures: {
    givenInTheFactoryExactlyWhereNotNamed: {
      description: "Give is offered exactly for a factory's own agent or step that does not name the skill",
      condition: ({ input: [holder], output }) => (output === 'give') === (holder.origin === 'factory' && !holder.named),
    },
    takenBackInTheFactoryExactlyWhereNamed: {
      description: "Take back is offered exactly for a factory's own agent or step that names the skill",
      condition: ({ input: [holder], output }) => (output === 'take-back') === (holder.origin === 'factory' && holder.named),
    },
    libraryOnItsPage: {
      description: 'An agent or a step of your library is changed on its own page, exactly',
      condition: ({ input: [holder], output }) => (output === 'page') === (holder.origin === 'user'),
    },
    othersReadOnly: {
      description: "A repository's or Nemia's own has nothing to press, exactly",
      condition: ({ input: [holder], output }) => (output === 'none') === (holder.origin === 'repo' || holder.origin === 'builtin'),
    },
  },
});

/** `skillGiveOf`'s type, which src/lib/skills.ts takes. */
export type SkillGiveOf = Implementation<typeof skillGiveSpec>;
