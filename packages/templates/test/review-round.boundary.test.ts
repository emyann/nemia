/**
 * sdlc's check on a review's own closeout (`sdlc/carried/review-round.ts`), run as build and quick run it, on closeout files: what it
 * reads of a closeout and what each verdict exits with. Which closeouts hold together is proved
 * (`contracts/review-round.contract.ts`); this holds the wiring to that function, and the narrowing the proof does not see: what counts
 * as a new card, as one that starts on its own, and as one that names the run and every finding.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { SDLC } from './template.ts';

const SCRIPT = path.join(SDLC, 'carried', 'review-round.ts');
const RUN = 'cache-the-list-a1b2';

type Severity = 'serious' | 'minor' | 'nit';

const finding = (severity: Severity, file: string, line: number | null) => ({ file, line, severity, what: 'w' });

const MINOR = finding('minor', 'src/a.ts', 12);
const NIT = finding('nit', 'README.md', null);

const BODY = `cli: Follow up on the cache\n\nRun ${RUN}.\n\n- minor src/a.ts:12: w\n- nit README.md: w\n`;

/** A follow-up that is one new card at rest, holding the run and both findings, but for what `over` changes. */
const card = (over: object = {}) => ({
  kind: 'Card',
  action: 'create',
  name: 'follow-up',
  resourceVersion: null,
  body: BODY,
  labels: ['area=cli', 'work=cleanup'],
  files: [],
  ...over,
});

/** Runs the check on `closeout`, the variables of `env` over those a run gives it; its exit and what it said on stderr. */
function checked(closeout: object | string, env: Record<string, string | undefined> = {}) {
  const file = path.join(scratch('wf-review-round-'), 'closeout.json');
  fs.writeFileSync(file, typeof closeout === 'string' ? closeout : JSON.stringify(closeout));
  const given = { PATH: process.env.PATH ?? '', WF_RUN: RUN, WF_CLOSEOUT: file, ...env };
  const ran = spawnSync(process.execPath, [SCRIPT], { env: given, encoding: 'utf8', timeout: 60_000 });
  return { code: ran.status, err: ran.stderr };
}

/** A closeout signed `done`, letting the work go on with a minor finding and a nit, and the follow-up `item`. */
const goesOn = (item: object = card()) => ({ outcome: 'done', again: false, findings: [MINOR, NIT], followUp: [item] });

describe('the round follows the severities', () => {
  test('a minor finding and a nit that let the work go on, with one whole card, pass', () => {
    const { code, err } = checked(goesOn());
    assert.equal(code, 0, err);
  });

  test('one serious finding among them that sends the work back, with no card, passes; REFUSED: the same one let through', () => {
    const findings = [MINOR, finding('serious', 'src/b.ts', 3), NIT];
    assert.equal(checked({ outcome: 'done', again: true, findings, followUp: [] }).code, 0);
    assert.equal(checked({ outcome: 'done', again: false, findings, followUp: [] }).code, 1);
  });
});

describe('what the follow-up card is', () => {
  const starting = ['sdlc/stage=sprint', 'sdlc/state=ready-to-work'];
  test.each([
    ['an edit of a card', card({ action: 'patch', name: 'other-card', resourceVersion: '3' })],
    ['a proposal', { kind: 'Proposal', action: 'create', name: 'p', title: 't', body: BODY, applyAt: 'approval', objects: [] }],
    ['a card with both labels that start it', card({ labels: ['area=cli', ...starting] })],
    ['a card that leaves out the line of a finding', card({ body: BODY.replace('src/a.ts:12', 'src/a.ts') })],
    ['a card that names a longer line than the finding has', card({ body: BODY.replace('src/a.ts:12', 'src/a.ts:120') })],
    ['a card that names a longer path than the finding has', card({ body: BODY.replace('README.md', 'docs/README.md') })],
    ['a card that leaves out a nit', card({ body: BODY.replace('README.md', 'the readme') })],
    ['a card that leaves out the run', card({ body: BODY.replace(RUN, 'this one') })],
    ['a card that names a longer run than this one', card({ body: BODY.replace(RUN, `${RUN}-2`) })],
  ])('REFUSED: %s', (_, item) => {
    assert.equal(checked(goesOn(item)).code, 1);
  });

  test.each([
    ['one of the two labels that start a card', card({ labels: ['area=cli', starting[0]] })],
    ['the run named by its branch', card({ body: BODY.replace(RUN, `wf/${RUN}/run`) })],
    ['a place in backticks, or at the end of a sentence', card({ body: `t\n\n${RUN}: \`src/a.ts:12\`, and README.md.` })],
  ])('a card with %s passes', (_, item) => {
    const { code, err } = checked(goesOn(item));
    assert.equal(code, 0, err);
  });

  test('what a card leaves out is named', () => {
    const { err } = checked(goesOn(card({ body: 't' })));
    for (const part of [RUN, 'src/a.ts:12', 'README.md']) assert.ok(err.includes(part), err);
  });
});

test('a blocked closeout passes unread', () => {
  assert.equal(checked({ outcome: 'blocked', again: false, findings: [finding('serious', 'src/b.ts', 3)], followUp: [] }).code, 0);
});

test.each([
  ['no WF_CLOSEOUT', goesOn(), { WF_CLOSEOUT: undefined }],
  ['no WF_RUN', goesOn(), { WF_RUN: undefined }],
  ['a closeout that is no JSON', '{', {}],
  ['findings with no severity', { ...goesOn(), findings: [{ file: 'a', line: 1 }] }, {}],
  ['no followUp', { ...goesOn(), followUp: undefined }, {}],
])('REFUSED, for a person: %s', (_, closeout, env) => {
  assert.equal(checked(closeout, env).code, 78);
});
