/**
 * The skills a try is counted against by the paths of their work (`applies:`), as the stats count them (agent-orchestrator,
 * src/stats/discipline.ts, `dueAppliesOf`): each skill the step's agent rendered into its own folder, and each skill of the run's frozen
 * home that the try's session was offered (the runtime task's `enabledSkills`).
 *
 * So a skill a factory moves into its home goes on being counted, touched against loaded, as a rendered one is: before, only the rendered
 * copies were read, and a home skill's figures went silent. A home skill counts only on a try that was offered it: a try whose offered
 * skills were not measured (a harness that keeps its own set, `'default'`) or a session not started in the home never had it in its
 * listing, so touching its paths without loading it is no miss. Where the step's own copy and the home hold a skill of one name, the
 * step's own is the one counted, as the step's own is the one its session loads.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One skill and the globs its `applies:` names, each from the folder a session works on (`apps/web/**`). */
export type SkillApplies = { readonly skill: string; readonly globs: readonly string[] };

const named = (list: readonly SkillApplies[], skill: string) => list.some((a) => a.skill === skill);
const sameGlobs = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((g, i) => g === b[i]);
const heldAs = (list: readonly SkillApplies[], one: SkillApplies) =>
  list.some((a) => a.skill === one.skill && sameGlobs(a.globs, one.globs));
const offeredOn = (offered: readonly string[] | null, skill: string) => offered !== null && offered.includes(skill);
const eachOnce = (list: readonly SkillApplies[]) => list.every((a, i) => !list.slice(0, i).some((b) => b.skill === a.skill));

const dueAppliesSpec = spec<
  (rendered: readonly SkillApplies[], home: readonly SkillApplies[], offered: readonly string[] | null) => SkillApplies[]
>({
  requires: ({ input: [rendered, home] }) => eachOnce(rendered) && eachOnce(home),
  ensures: {
    aRenderedSkillCounts: {
      description: "Each skill the step's agent rendered is counted, with the globs its own copy names",
      condition: ({ input: [rendered], output }) => rendered.every((r) => heldAs(output, r)),
    },
    anOfferedHomeSkillCounts: {
      description: 'A skill of the home the try was offered, and the step renders no copy of, is counted',
      condition: ({ input: [rendered, home, offered], output }) =>
        home.every((h) => named(rendered, h.skill) || !offeredOn(offered, h.skill) || named(output, h.skill)),
    },
    aHomeSkillKeepsItsGlobs: {
      description: 'A skill counted that the step renders no copy of is counted with the globs the home names',
      condition: ({ input: [rendered, home], output }) =>
        output.every((o) => named(rendered, o.skill) || home.some((h) => h.skill === o.skill && sameGlobs(h.globs, o.globs))),
    },
    anUnofferedHomeSkillDoesNot: {
      description: 'A skill of the home the try was not offered, or whose offer was not measured, is not counted',
      condition: ({ input: [rendered, home, offered], output }) =>
        home.every((h) => named(rendered, h.skill) || offeredOn(offered, h.skill) || !named(output, h.skill)),
    },
    theStepsOwnCopyWins: {
      description: "Where the step's own copy and the home hold a skill of one name, the skill is counted by the step's own globs alone",
      condition: ({ input: [rendered], output }) =>
        output.every((o) => !named(rendered, o.skill) || rendered.some((r) => r.skill === o.skill && sameGlobs(r.globs, o.globs))),
    },
    nothingElseCounts: {
      description: 'Every skill counted is one the step rendered or one of the home',
      condition: ({ input: [rendered, home], output }) => output.every((o) => named(rendered, o.skill) || named(home, o.skill)),
    },
    eachSkillOnce: {
      description: 'No skill is counted twice',
      condition: ({ output }) => eachOnce(output),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type DueAppliesOf = Implementation<typeof dueAppliesSpec>;
