/** A Skill as a proposal carries it: the spec of `objects`, and where one it makes is stored. */
import { Schema } from 'effect';
import { SkillSpec } from 'objects';

/**
 * A Skill as a proposal writes it: its spec, and where one it makes is stored, the factory's files where it says nothing. A change leaves
 * a skill where it is stored, so one that says another place is refused (`skillPlace`).
 */
export const SkillProposed = SkillSpec.mapFields((fields) => ({
  ...fields,
  storedIn: Schema.optionalKey(
    Schema.Literals(['home', 'factory']).annotate({
      description:
        "Where a skill a proposal makes is stored: the factory's home, whose skills every step is offered, or its files, where a step or an agent names it; the files where absent.",
    }),
  ),
}));
export type SkillProposed = typeof SkillProposed.Type;
