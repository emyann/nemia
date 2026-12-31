/**
 * The ways out of a refused start or filing (`fixes.ts`), each builder on what it is given: the lines it says, with none left out by the
 * judge, which fails where a command or an argument of the table is renamed. That a changed argument keeps the others is proved
 * (`packages/objects/contracts/again-values.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { ACT_WORDS, fixLines, type RefusalRemedy } from 'objects';
import {
  followServerFixes,
  cardlessFixes,
  cardRepoFixes,
  cardStartCall,
  FILE_CALL,
  gateFixes,
  awaitedKeyFixes,
  goneFileFixes,
  goneUploadFixes,
  joinFixes,
  labelCall,
  labelFixes,
  noCardFixes,
  noFactoryFixes,
  noHandedCardFixes,
  noLogFixes,
  noProductFixes,
  strayFixes,
  noRunFixes,
  noWorkflowFixes,
  unknownRunFixes,
  queueCall,
  queuedFixes,
  queueFactoryFixes,
  queueWriteFixes,
  refusalWords,
  resendCall,
  resendCardFixes,
  rulesFixes,
  runInPlayFixes,
  severalFactoriesFixes,
  START_CALL,
  startCallOf,
  startedFixes,
  unansweredFixes,
  unfilledFixes,
  unofferedFixes,
  untrustedFixes,
} from './fixes.ts';
import { Invalid } from '../refusal/refusal.ts';

const DEV = { name: 'dev', workflows: ['quick', 'build'] };
const TEAM = { key: 'team', value: 'x', takes: ['core', 'board'] };

/** The command lines of `remedies`, one list for each, none for a hint. */
const commands = (remedies: readonly RefusalRemedy[]) =>
  remedies.map((one) => ('hint' in one ? [] : [...one.acts.map(({ line }) => line), ...(one.again === undefined ? [] : [one.again.line])]));

const ROWS: Readonly<Record<string, readonly [readonly RefusalRemedy[], readonly (readonly string[])[]]>> = {
  'days of a factory that do not read': [
    followServerFixes('shop'),
    [['nemia retention shop --succeeded-days server --failed-days server --transcripts-days server']],
  ],
  'unofferedFixes(DEV, START_CALL)': [
    unofferedFixes(DEV, START_CALL),
    [["nemia start '<brief>' --workflows '<build|quick>'"], ['nemia edit factories/dev', "nemia start '<brief>'"]],
  ],
  "unofferedFixes(DEV, cardStartCall('fix-it'))": [
    unofferedFixes(DEV, cardStartCall('fix-it')),
    [["nemia start fix-it --workflows '<build|quick>'"], ['nemia edit factories/dev', 'nemia start fix-it']],
  ],
  'unofferedFixes(DEV, FILE_CALL)': [
    unofferedFixes(DEV, FILE_CALL),
    [["nemia inbox add '<idea>' --workflow '<build|quick>'"], ['nemia edit factories/dev', "nemia inbox add '<idea>'"]],
  ],
  "unofferedFixes(DEV, queueCall('fix-it'))": [
    unofferedFixes(DEV, queueCall('fix-it')),
    [["nemia inbox queue fix-it --workflow '<build|quick>'"], ['nemia edit factories/dev', 'nemia inbox queue fix-it']],
  ],
  "unofferedFixes(DEV, resendCall('Card', 'fix-it'))": [
    unofferedFixes(DEV, resendCall('Card', 'fix-it')),
    [["nemia inbox resend fix-it --workflow '<build|quick>'"], ['nemia edit factories/dev', 'nemia inbox resend fix-it']],
  ],
  "unofferedFixes(DEV, resendCall('Run', 'r-1'))": [
    unofferedFixes(DEV, resendCall('Run', 'r-1')),
    [["nemia resend r-1 --workflow '<build|quick>'"], ['nemia edit factories/dev', 'nemia resend r-1']],
  ],
  'unofferedFixes(DEV)': [unofferedFixes(DEV), [['nemia edit factories/dev']]],
  'unofferedFixes({ ...DEV, workflows: [] }, START_CALL)': [
    unofferedFixes({ ...DEV, workflows: [] }, START_CALL),
    [['nemia edit factories/dev', "nemia start '<brief>'"]],
  ],
  "noWorkflowFixes(cardStartCall('fix-it'), DEV.workflows)": [
    noWorkflowFixes(cardStartCall('fix-it'), DEV.workflows),
    [["nemia start fix-it --workflows '<build|quick>'"]],
  ],
  "noWorkflowFixes(queueCall('fix-it'), undefined)": [
    noWorkflowFixes(queueCall('fix-it'), undefined),
    [["nemia inbox queue fix-it --workflow '<workflow>'"]],
  ],
  "unknownRunFixes('resend')": [unknownRunFixes('resend'), [["nemia resend '<run>'"]]],
  "unknownRunFixes('label')": [unknownRunFixes('label'), [["nemia label '<runs/id>' '<labels>'"]]],
  "noWorkflowFixes(cardStartCall('fix-it'), [])": [noWorkflowFixes(cardStartCall('fix-it'), []), [[]]],
  "noFactoryFixes(START_CALL, ['shop', 'dev'])": [
    noFactoryFixes(START_CALL, ['shop', 'dev']),
    [
      ["nemia start '<brief>' --factory '<dev|shop>'"],
      [
        "nemia factory add '<factory>' --volume '<folder:rw>'",
        "nemia edit '<factories/name>'",
        "nemia start '<brief>' --factory '<factory>'",
      ],
    ],
  ],
  "noFactoryFixes(cardStartCall('fix-it'), [])": [
    noFactoryFixes(cardStartCall('fix-it'), []),
    [["nemia factory add '<factory>' --volume '<folder:rw>'", "nemia edit '<factories/name>'", "nemia start fix-it --factory '<factory>'"]],
  ],
  "severalFactoriesFixes(START_CALL, ['shop', 'dev'])": [
    severalFactoriesFixes(START_CALL, ['shop', 'dev']),
    [["nemia start '<brief>' --factory '<dev|shop>'"]],
  ],
  "queueFactoryFixes('fix-it.md', ['dev'])": [queueFactoryFixes('fix-it.md', ['dev']), [[]]],
  "queueFactoryFixes('fix-it.md', [])": [
    queueFactoryFixes('fix-it.md', []),
    [["nemia factory add '<factory>' --volume '<folder:rw>'", "nemia edit '<factories/name>'"]],
  ],
  "startedFixes('fix-it')": [startedFixes('fix-it'), [['nemia inbox resend fix-it'], ["nemia inbox add '<idea>'"]]],
  "queuedFixes('fix-it', 'dev')": [queuedFixes('fix-it', 'dev'), [['nemia inbox queue fix-it --off', 'nemia inbox queue fix-it']]],
  "noCardFixes('start')": [noCardFixes('start'), [["nemia start '<card>'"], ["nemia inbox add '<idea>'"]]],
  "noCardFixes('inbox queue')": [noCardFixes('inbox queue'), [["nemia inbox queue '<card>'"], ["nemia inbox add '<idea>'"]]],
  "noCardFixes('inbox resend')": [noCardFixes('inbox resend'), [["nemia inbox resend '<card>'"], ["nemia inbox add '<idea>'"]]],
  "noCardFixes('label')": [noCardFixes('label'), [["nemia label '<cards/name>' '<labels>'"], ["nemia inbox add '<idea>'"]]],
  'noCardFixes()': [noCardFixes(), [["nemia inbox add '<idea>'"]]],
  "noHandedCardFixes(START_CALL, 'gone')": [
    noHandedCardFixes(START_CALL, 'gone'),
    [["nemia start '<brief>' --card '<card>'"], ["nemia inbox add '<idea>'"]],
  ],
  "noRunFixes(START_CALL, 'after', 'r-9')": [noRunFixes(START_CALL, 'after', 'r-9'), [["nemia start '<brief>' --after '<run>'"]]],
  "noRunFixes(START_CALL, 'context', 'r-9')": [noRunFixes(START_CALL, 'context', 'r-9'), [["nemia start '<brief>' --from '<run>'"]]],
  "labelFixes('dev', [TEAM], START_CALL)": [
    labelFixes('dev', [TEAM], START_CALL),
    [["nemia start '<brief>' --label '<team=core|team=board>'"]],
  ],
  "labelFixes('dev', [TEAM], FILE_CALL)": [
    labelFixes('dev', [TEAM], FILE_CALL),
    [["nemia inbox add '<idea>' --label '<team=core|team=board>'"]],
  ],
  "labelFixes('dev', [TEAM], labelCall('cards/fix-it'))": [
    labelFixes('dev', [TEAM], labelCall('cards/fix-it')),
    [["nemia label cards/fix-it '<team=core|team=board>'"]],
  ],
  "labelFixes('dev', [TEAM, { ...TEAM, key: 'area' }], START_CALL)": [
    labelFixes('dev', [TEAM, { ...TEAM, key: 'area' }], START_CALL),
    [["nemia start '<brief>' --label '<team=core|team=board>'"], ["nemia start '<brief>' --label '<area=core|area=board>'"]],
  ],
  "labelFixes('dev', [TEAM])": [labelFixes('dev', [TEAM]), [[]]],
  "noLogFixes('/store/daemon.log')": [noLogFixes('/store/daemon.log'), [[]]],
  "runInPlayFixes('r-1')": [runInPlayFixes('r-1'), [[], ['nemia cancel r-1']]],
  'noProductFixes()': [noProductFixes(), [[]]],
  'strayFixes()': [strayFixes(), [['nemia prune --strays']]],
  'cardlessFixes()': [cardlessFixes(), [["nemia inbox add '<idea>'"]]],
  "rulesFixes('dev', START_CALL)": [rulesFixes('dev', START_CALL), [['nemia factory words dev --clear-rules', "nemia start '<brief>'"]]],
  "untrustedFixes('dev', cardStartCall('fix-it'))": [
    untrustedFixes('dev', cardStartCall('fix-it')),
    [[], ['nemia factory trust dev', 'nemia start fix-it']],
  ],
  'untrustedFixes(undefined)': [untrustedFixes(undefined), [[]]],
  "unfilledFixes('dev', 'build', ['plan', 'review'])": [unfilledFixes('dev', 'build', ['plan', 'review']), [[]]],
  "awaitedKeyFixes('dev', two keys)": [
    awaitedKeyFixes('dev', [
      { name: 'github', key: 'token' },
      { name: 'npm', key: 'read' },
    ]),
    [['nemia factory secret set dev github token', 'nemia factory secret set dev npm read']],
  ],
  "goneFileFixes('fix-it', 'dev')": [goneFileFixes('fix-it', 'dev'), [["nemia inbox attach fix-it '<file>'", 'nemia start fix-it']]],
  'goneUploadFixes(START_CALL)': [goneUploadFixes(START_CALL), [["nemia start '<brief>'"]]],
  "gateFixes(START_CALL, 'desing', ['plan', 'review'])": [
    gateFixes(START_CALL, 'desing', ['plan', 'review']),
    [["nemia start '<brief>' --gate '<plan|review>'"]],
  ],
  "queueWriteFixes('fix-it', true)": [queueWriteFixes('fix-it', true), [['nemia inbox queue fix-it --off']]],
  "queueWriteFixes('fix-it', false)": [queueWriteFixes('fix-it', false), [['nemia inbox queue fix-it']]],
  "cardRepoFixes('dev')": [cardRepoFixes('dev'), [['nemia edit factories/dev']]],
  'cardRepoFixes(undefined)': [cardRepoFixes(undefined), [[]]],
  "resendCardFixes('fix-it', 'build')": [resendCardFixes('fix-it', 'build'), [['nemia inbox resend fix-it --workflow build']]],
  "unansweredFixes('r-1', 'plan', 1, 'dev')": [
    unansweredFixes('r-1', 'plan', 1, 'dev'),
    [['nemia decide r-1', "nemia approve r-1 plan --answer '<1=letter>'"]],
  ],
  "unansweredFixes('r-1', 'plan', 2)": [
    unansweredFixes('r-1', 'plan', 2),
    [['nemia decide r-1', "nemia approve r-1 plan --answer '<n=letter, once for each question>'"]],
  ],
  'a join with a part whose run takes a retry, and one whose run takes none': [
    joinFixes([
      { part: 'first', run: 'r-2', tried: 'implement', factory: 'dev' },
      { part: 'second', run: 'r-3', factory: 'dev' },
    ]),
    [['nemia retry r-2 implement']],
  ],
  'a start no person made has the commands alone': [
    rulesFixes('dev', startCallOf({ startedBy: {} })),
    [['nemia factory words dev --clear-rules']],
  ],
};

describe('each refusal has its ways out, every one taken by the commands table', () => {
  for (const [name, [remedies, lines]] of Object.entries(ROWS)) test(name, () => assert.deepEqual(commands(remedies), lines));
});

test('a refusal said in words alone keeps its ways out, and anything else thrown is its message', () => {
  const remedies = unofferedFixes(DEV);
  assert.deepEqual(refusalWords(new Invalid({ message: 'refused', details: { remedies } })).split('\n'), [
    'refused',
    ...fixLines(ACT_WORDS, remedies),
  ]);
  assert.equal(refusalWords(new Error('broken')), 'broken');
  assert.equal(refusalWords('thrown'), 'thrown');
});
