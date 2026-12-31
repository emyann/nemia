/**
 * The fixes the landing's programs write (`programs/landing/remedies.ts`), each judged by Nemia's own readers, since the api
 * refuses a fix of another form, or a command it would not take, and the condition is then never written: the form by `remediesTyped`, an
 * act by `actJudged`. The facts each is given are long ones, a name of a branch at git's length or a list of several.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ACT_WORDS, actJudged, type Remedy, remediesTyped } from 'objects';
import type { Written as Watched } from '../programs/github/states.ts';
import type { Written as Landed } from '../programs/local-landing/land.ts';
import { askAgain, type Mend, MENDS, mended, recheck, relabel, sendBack } from '../programs/landing/remedies.ts';
import { commandsOf } from './origin.ts';

const AT = { id: 'factory-the-landing-s-refusa-d443', step: 'land' };
const PR = { number: 12_345, url: 'https://github.com/o/r/pull/12345' };
const BRANCH = `wf/${'long-'.repeat(40)}/run`;
const PAGE = 'https://github.com/o/r/actions/runs/1234';

/** Whether Nemia would take `remedies`: their form, and each command. */
const taken = (remedies: readonly Remedy[]) =>
  remediesTyped(JSON.stringify(remedies)) !== undefined &&
  remedies.every((one) => !('acts' in one) || one.acts.every((act) => actJudged(ACT_WORDS, act) === null));

/** Each mend of the catalogue, on long facts. */
const SAID = {
  noGh: MENDS.noGh(),
  signedOut: MENDS.signedOut(),
  noOrigin: MENDS.noOrigin('/a/folder'),
  labelRule: MENDS.labelRule(),
  missingLabels: MENDS.missingLabels(['one', 'two'], 'https://github.com/o/r'),
  several: MENDS.several(PR, BRANCH),
  severalMerged: MENDS.severalMerged(PR, BRANCH, BRANCH),
  draft: MENDS.draft(PR),
  otherBase: MENDS.otherBase(PR, BRANCH),
  noBranch: MENDS.noBranch(PR, BRANCH),
  apart: MENDS.apart(PR, BRANCH),
  noMergeCommit: MENDS.noMergeCommit(PR),
  squashed: MENDS.squashed(PR, BRANCH),
  noPull: MENDS.noPull(),
  leftOutMerged: MENDS.leftOutMerged(PR, BRANCH),
  leftOut: MENDS.leftOut(PR, BRANCH, BRANCH),
  ejected: MENDS.ejected(PR, BRANCH),
  queueMethod: MENDS.queueMethod(PR, BRANCH),
  declined: MENDS.declined(PR),
  rerun: MENDS.rerun(PAGE),
  baseRed: MENDS.baseRed(BRANCH, PAGE),
  pushDeclined: MENDS.pushDeclined(BRANCH),
  linked: MENDS.linked(`/a/folder/logs/refs/heads/${BRANCH}`),
  linkedHead: MENDS.linkedHead('/a/folder/worktrees/run/HEAD'),
  leftMerging: MENDS.leftMerging(MENDS.linked('/a/folder/index'), '/a/worktree'),
  unlisted: MENDS.unlisted('/a/folder/logs/refs/heads'),
  stray: MENDS.stray(`/a/folder/refs/heads/${BRANCH}`),
  strayBranch: MENDS.strayBranch(`/a/folder/refs/heads/${BRANCH}`, '/a/folder', BRANCH, 'a'.repeat(40)),
  strayHead: MENDS.strayHead('/a/folder/HEAD', '/a/worktree', BRANCH, true),
  nested: MENDS.nested(BRANCH),
  unclean: MENDS.unclean('/a/folder'),
  commandFailed: MENDS.commandFailed('landingRefresh', { at: '/a/folder', onto: BRANCH }, true),
  unstaged: MENDS.unstaged(),
  outside: MENDS.outside(),
  git: MENDS.git('/a/folder'),
} satisfies Record<keyof typeof MENDS, Mend>;

test('each step outside Nemia is a hint Nemia takes, then the recheck of the step, or the end of a run no recheck could pass', () => {
  for (const [name, mend] of Object.entries(SAID)) {
    const remedies = mended(AT, mend);
    assert.ok(taken(remedies), name);
    const ends = ['squashed', 'severalMerged'].includes(name);
    assert.deepEqual(commandsOf({ remedies }), [ends ? `nemia cancel ${AT.id}` : `nemia retry ${AT.id} land --recheck`], name);
    assert.equal('link' in remedies[0], 'link' in mend, name);
  }
});

test('each command is one Nemia takes, the label or the send-back before the recheck', () => {
  const again = `nemia retry ${AT.id} land --recheck`;
  const rows: [Remedy[], string[]][] = [
    [[recheck(AT)], [again]],
    [relabel(AT, ['work=fix', 'work=docs', 'work=fix']), [`nemia label runs/${AT.id} '<work=fix|work=docs>' --overwrite`, again]],
    [relabel(AT, ['work=fix']), [`nemia label runs/${AT.id} work=fix --overwrite`, again]],
    [sendBack(AT, false), [`nemia refresh ${AT.id} --base`, again]],
    [sendBack(AT, true), [`nemia refresh ${AT.id} --base --message '<what to fix>'`, again]],
    [askAgain(AT), [`nemia retry ${AT.id} land --message '<the conflict>'`, again]],
  ];
  for (const [remedies, commands] of rows) {
    assert.ok(taken(remedies), commands[0]);
    assert.deepEqual(commandsOf({ remedies }), commands);
  }
});

test('a link GitHub gives in another form is left out, since the whole write would be refused for it', () => {
  const mend = { ...SAID.draft, link: 'ssh://github.com/o/r' };
  assert.ok(!taken([{ name: mend.name, hint: mend.hint, link: mend.link }]));
  assert.ok(taken(mended(AT, mend)));
});

test('REFUSED: a name past 60 characters, a label that reads as a flag, an argument the command has not', () => {
  assert.ok(!taken(mended(AT, { name: 'x'.repeat(61), hint: 'Do it.', once: 'it is done' })));
  assert.ok(!taken(relabel(AT, ['-x=fix', 'work=fix'])));
  assert.ok(
    !taken([
      { name: 'Retry', acts: [{ command: 'retry', args: { runId: { value: 'r-1' }, step: { value: 'land' }, twice: { value: true } } }] },
    ]),
  );
});

test('a False left to a person, or due a recheck, does not compile without its fixes', () => {
  const word = { status: 'False', unblock: 'person', message: 'Why.' } as const;
  // @ts-expect-error -- the GitHub program's False for a person carries its fixes.
  const watched: Watched<'pushed'> = { ...word, reason: 'Blocked' };
  // @ts-expect-error -- so does the checkout's.
  const landed: Landed = { ...word, reason: 'Unstarted' };
  assert.deepEqual([watched.status, landed.status], ['False', 'False']);
});
