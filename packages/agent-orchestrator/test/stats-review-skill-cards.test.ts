/**
 * What the stats review's skill cards read of `nemia stats --json` (`skillCardFacts`, `workflows/stats review/skill-cards.ts`): each
 * field of one
 * card's facts, narrowed off the stats of its factory over the skill window. The verdict over them is proved by its contract
 * (`contracts/skill-cards.contract.ts`); this holds the narrowing, which the contract does not.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { skillCardFacts, type SkillOfCard, type SkillStats } from '../workflows/stats-review/skill-cards.ts';

const NEW: SkillOfCard = {
  name: 'write-the-spec',
  where: 'home',
  load: 'Load it before you write a spec.',
  covers: ['the spec layout'],
  steps: ['design'],
  retires: '',
  written: '',
  signs: [],
};

const stats = (steps: NonNullable<SkillStats['all']>['steps'], tallies: NonNullable<SkillStats['all']>['tallies'] = []) =>
  ({ all: { steps, tallies } }) satisfies SkillStats;

describe('skillCardFacts reads one card off the stats', () => {
  test('a refused sign is found by its call and by its command, with the runs it came back in', () => {
    const s = stats([
      {
        step: 'implement',
        denials: [{ call: 'Bash(cd)', runs: 4, commands: [{ command: 'cd /r && ls', runs: 2 }] }],
      },
    ]);
    const signs = [
      { kind: 'refused', step: 'implement', key: 'Bash(cd)' },
      { kind: 'refused', step: 'implement', key: 'cd /r && ls' },
      { kind: 'refused', step: 'implement', key: 'Bash(git)' },
      { kind: 'refused', step: 'review', key: 'Bash(cd)' },
    ] as const;
    assert.deepEqual(skillCardFacts('new-skill', { ...NEW, steps: ['implement'], signs: [...signs] }, s, []).signs, [
      { found: true, runs: 4 },
      { found: true, runs: 2 },
      { found: false, runs: 0 },
      { found: false, runs: 0 },
    ]);
  });
  test("a finding's rule and a worked-out topic are found by their tally, on the step named", () => {
    const s = stats(
      [],
      [
        { step: 'review', tally: 'findings.rule=CLAUDE.md: keep it small', total: { runs: 3 } },
        { step: 'design', tally: 'workedOut.topic=spec-layout', total: { runs: 5 } },
      ],
    );
    const signs = [
      { kind: 'finding', step: 'review', key: 'CLAUDE.md: keep it small' },
      { kind: 'worked-out', step: 'design', key: 'spec-layout' },
      { kind: 'worked-out', step: 'review', key: 'spec-layout' },
    ] as const;
    assert.deepEqual(skillCardFacts('new-skill', { ...NEW, signs: [...signs] }, s, []).signs, [
      { found: true, runs: 3 },
      { found: true, runs: 5 },
      { found: false, runs: 0 },
    ]);
  });
  test('the listing is full where the new skill would pass a measured budget, and never where none is measured', () => {
    const at = (budget: number | null) =>
      skillCardFacts('new-skill', NEW, stats([{ step: 'design', listing: { tokens: 90, budget } }]), []).full;
    assert.equal(at(100), true, '90 and the new skill pass 100');
    assert.equal(at(1000), false);
    assert.equal(at(null), false, 'an unmeasured budget is never full');
  });
  test('a skill is already offered where a step named is offered it, by its bare name', () => {
    const s = stats([{ step: 'design', skills: [{ skill: 'app:write-the-spec', count: 0, offered: 2 }] }]);
    assert.equal(skillCardFacts('new-skill', NEW, s, []).alreadyOffered, true);
    assert.equal(skillCardFacts('new-skill', { ...NEW, steps: ['review'] }, s, []).alreadyOffered, false);
  });
  test('the skill to retire is offered only where every step named offers it', () => {
    const s = stats([
      { step: 'design', skills: [{ skill: 'react-aria', count: 0, offered: 2 }] },
      { step: 'review', skills: [] },
    ]);
    const of = (steps: string[], retires: string) => skillCardFacts('new-skill', { ...NEW, steps, retires }, s, []).retires;
    assert.equal(of(['design'], 'react-aria'), 'offered');
    assert.equal(of(['design', 'review'], 'react-aria'), 'unoffered');
    assert.equal(of(['design'], ''), 'none');
  });
  test('a retire card counts the steps offered the skill and its loads over every step, and a kept one by its bare name', () => {
    const s = stats([
      { step: 'design', skills: [{ skill: 'react-aria', count: 0, offered: 2 }] },
      { step: 'implement', skills: [{ skill: 'react-aria', count: 0, offered: 1 }] },
      { step: 'review', skills: [{ skill: 'react-aria', count: 0, offered: null }] },
    ]);
    const facts = skillCardFacts('retire-skill', { ...NEW, name: 'react-aria', steps: [] }, s, ['react-aria']);
    assert.deepEqual([facts.offeredSteps, facts.loads, facts.kept], [2, 0, true]);
    assert.equal(skillCardFacts('retire-skill', { ...NEW, name: 'react-aria', steps: [] }, s, []).kept, false);
  });
});
