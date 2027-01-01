/**
 * Whether a proposal may remove a skill of a factory's tree or its home (agent-orchestrator, src/propose/skill-removal.ts,
 * `skillRemoval`), read where the objects written before it leave the factory: an agent or a step the same proposal takes the name off no
 * longer names it. A name that would then find nothing is refused, as every write that leaves a reference naming nothing is; one still
 * found elsewhere (a repository's, a shared folder's, the library's or Nemia's own skill of that name) goes on, and the gate says who
 * names it. No run is asked: a run keeps its own copy of every skill it was given when it started.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A skill as its removal is judged: the agents and the steps that name it, and whether its name is found once it is gone. */
export type SkillRemovalFacts = { readonly namedBy: readonly string[]; readonly foundElsewhere: boolean };

/** What the removal is: refused or made, either way with who names the skill. */
export type SkillRemoval = { readonly kind: 'refused' | 'removed'; readonly namedBy: readonly string[] };

const skillRemovalSpec = spec<(skill: SkillRemovalFacts) => SkillRemoval>({
  ensures: {
    refusedExactlyWhenANameFindsNothing: {
      description: 'A removal is refused exactly where an agent or a step names the skill and would find none of that name',
      condition: ({ input: [s], output }) => (output.kind === 'refused') === (s.namedBy.length > 0 && !s.foundElsewhere),
    },
    saysEachNamer: {
      description: 'Refused or made, a removal says every agent and step that names the skill',
      condition: ({ input: [s], output }) => s.namedBy.every((name) => output.namedBy.includes(name)),
    },
    saysNoOther: {
      description: 'A removal says no agent or step that does not name the skill',
      condition: ({ input: [s], output }) => output.namedBy.every((name) => s.namedBy.includes(name)),
    },
  },
});

/** `skillRemoval`'s type, which the code takes: it then imports nothing of tsverify. */
export type SkillRemovalOf = Implementation<typeof skillRemovalSpec>;
