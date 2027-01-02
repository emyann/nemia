/**
 * The words of the moved reads (`src/commands-reads.ts`): `record`, `step`, `check-output` and `watch`, each line read
 * by its own spec and refused, a `CommandRefused`, by it or by its `check`, naming what to type. A label query the grammar refuses is the
 * api's to refuse, in the grammar's words: `apps/api/src/gauges/feed.test.ts` holds the stream's 422 of `message=hi`, `No/pe=x` and an
 * empty one, which the old command line refused itself.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  CHECK_OUTPUT_WORDS,
  CommandRefused,
  DAEMON_LOG_WORDS,
  INBOX_ADD_WORDS,
  parseArgv,
  PROGRAMS_LOG_WORDS,
  READ_WORDS,
  RECORD_WORDS,
  selectorFlag,
  STEP_WORDS,
  WATCH_WORDS,
  type Args,
  type CommandWords,
} from 'objects';

/** The key `-l` fills, as its builder names it. */
const QUERY = selectorFlag('nemia get runs').key ?? '';

/** What `words` make of `argv`: the arguments, or what refused them, by the spec or by the check, and `help` for a line it helps. */
function readOf(words: CommandWords, argv: readonly string[]) {
  try {
    const args = parseArgv(words.spec, argv);
    if (args === undefined) {
      const made: { args: Args } | { refused: string } | 'help' = 'help' as const;
      return made;
    }
    const wrong = words.check?.(args);
    {
      const made: { args: Args } | { refused: string } | 'help' = wrong ? { refused: wrong } : { args };
      return made;
    }
  } catch (err) {
    assert.ok(err instanceof CommandRefused, `${String(err)} is a CommandRefused`);
    {
      const made: { args: Args } | { refused: string } | 'help' = { refused: err.message };
      return made;
    }
  }
}

/** The words `words` refuse `argv` in, which must name each of `fixes`. */
function refused(words: CommandWords, argv: readonly string[], ...fixes: string[]) {
  const read = readOf(words, argv);
  assert.ok(typeof read === 'object' && 'refused' in read, `${words.name} ${argv.join(' ')} is refused: ${JSON.stringify(read)}`);
  for (const fix of fixes) assert.ok(read.refused.includes(fix), `${read.refused} names ${fix}`);
}

/** The arguments `words` read of `argv`, refused by neither the spec nor the check. */
function argsOf(words: CommandWords, argv: readonly string[]) {
  const read = readOf(words, argv);
  assert.ok(typeof read === 'object' && 'args' in read, `${words.name} ${argv.join(' ')} is read: ${JSON.stringify(read)}`);
  return read.args satisfies Args;
}

test('the group lists each read once, in the order the help lists them', () => {
  assert.deepEqual(
    READ_WORDS.map((w) => w.name),
    ['record', 'step', 'check-output', 'download', 'watch'],
  );
});

describe('a read takes its flag wherever it stands among its positionals, before them as after', () => {
  const rows: ReadonlyArray<readonly [string, CommandWords, readonly string[], readonly string[]]> = [
    ['record --include', RECORD_WORDS, ['r-1', '--include', 'lines'], ['--include', 'lines', 'r-1']],
    ['step --try', STEP_WORDS, ['r-1', 'impl', '--try', '1'], ['--try', '1', 'r-1', 'impl']],
  ];
  for (const [row, words, after, before] of rows) test(row, () => assert.deepEqual(argsOf(words, before), argsOf(words, after)));
});

describe('record and step: a run, a step, a try and the parts read; REFUSED: a word or a flag more, naming what each takes', () => {
  test('record, parts', () =>
    assert.deepEqual(argsOf(RECORD_WORDS, ['r', '--include', 'record,lines']), { runId: 'r', include: 'record,lines' }));
  test('record, a flag where the run stands', () => refused(RECORD_WORDS, ['--x'], 'nemia record'));
  test('record, a word more', () => refused(RECORD_WORDS, ['r', 'extra'], 'nemia record', 'extra'));
  test('record, --include twice', () =>
    refused(RECORD_WORDS, ['r', '--include', 'a', '--include', 'b'], 'nemia record takes --include once'));
  test('step, a try', () => assert.deepEqual(argsOf(STEP_WORDS, ['r', 's', '--try', '2']), { runId: 'r', step: 's', try: '2' }));
  test('step, parts', () =>
    assert.deepEqual(argsOf(STEP_WORDS, ['r', 's', '--include', 'told,path']), { runId: 'r', step: 's', include: 'told,path' }));
  test('step, a word more', () => refused(STEP_WORDS, ['r', 's', 'extra'], 'nemia step', 'not extra.'));
  test('step, fields', () =>
    assert.deepEqual(argsOf(STEP_WORDS, ['r', 's', '--fields', 'plan,open', '--json']), {
      runId: 'r',
      step: 's',
      fields: 'plan,open',
      json: true,
    }));
  test('step, --fields twice', () => refused(STEP_WORDS, ['r', 's', '--fields', 'a', '--fields', 'b'], 'nemia step takes --fields once'));
  test('step, --try twice', () => refused(STEP_WORDS, ['r', 's', '--try', '1', '--try', '2'], 'nemia step takes --try once'));
});

describe('check-output: a try, a stream, a page and a match read; REFUSED: the last lines beside a start or a limit, a flag twice', () => {
  test('every flag', () =>
    assert.deepEqual(argsOf(CHECK_OUTPUT_WORDS, ['r', 's', '--try', '2', '--stderr', '--from', '3', '--limit', '4', '--match', 'fail']), {
      runId: 'r',
      step: 's',
      try: '2',
      stream: 'stderr',
      from: '3',
      limit: '4',
      match: 'fail',
    }));
  test('the last lines', () =>
    assert.deepEqual(argsOf(CHECK_OUTPUT_WORDS, ['r', 's', '--last', '9']), { runId: 'r', step: 's', last: '9' }));
  test('--last beside --from', () => refused(CHECK_OUTPUT_WORDS, ['r', 's', '--last', '9', '--from', '2'], 'nemia check-output', '--last'));
  test('--last beside --limit', () =>
    refused(CHECK_OUTPUT_WORDS, ['r', 's', '--last', '9', '--limit', '2'], 'nemia check-output', '--limit'));
  test('the lines before a line', () =>
    assert.deepEqual(argsOf(CHECK_OUTPUT_WORDS, ['r', 's', '--before', '230', '--limit', '5']), {
      runId: 'r',
      step: 's',
      before: '230',
      limit: '5',
    }));
  test('--before beside --from', () =>
    refused(CHECK_OUTPUT_WORDS, ['r', 's', '--before', '9', '--from', '2'], 'nemia check-output', '--before'));
  test('--last beside --before', () =>
    refused(CHECK_OUTPUT_WORDS, ['r', 's', '--last', '9', '--before', '2'], 'nemia check-output', '--last'));
  test('--match twice', () =>
    refused(CHECK_OUTPUT_WORDS, ['r', 's', '--match', 'a', '--match', 'b'], 'nemia check-output takes --match once'));
});

describe("the inbox's manual: nemia inbox add --help prints every form of the inbox", () => {
  test('--help, its manual, which says the list is nemia get cards', () => {
    assert.equal(readOf(INBOX_ADD_WORDS, ['--help']), 'help');
    assert.ok(INBOX_ADD_WORDS.manual.includes('nemia get cards'), 'the manual says how the cards are listed');
    assert.ok(INBOX_ADD_WORDS.manual.includes('nemia inbox queue'), 'the manual says every form of the inbox');
  });
});

describe('watch: a cursor and every flag read; REFUSED: a cursor that is empty, two, a flag it does not take, a cursor beside its file', () => {
  test('-l given once for each label, collected in order', () =>
    assert.deepEqual(argsOf(WATCH_WORDS, ['-l', 'agent=implementer', '-l', 'kind=Step']), { [QUERY]: ['agent=implementer', 'kind=Step'] }));
  test('every flag', () =>
    assert.deepEqual(argsOf(WATCH_WORDS, ['--once', '12', '-l', 'factory=acme', '--json']), {
      cursor: '12',
      once: true,
      [QUERY]: ['factory=acme'],
      json: true,
    }));
  test('a cursor is the text a read printed: the api judges it', () => assert.deepEqual(argsOf(WATCH_WORDS, ['f12']), { cursor: 'f12' }));
  test('a cursor that is empty', () => refused(WATCH_WORDS, [''], 'nemia watch takes one cursor at most', '`cursor:` line'));
  test('two cursors', () => refused(WATCH_WORDS, ['1', '2'], 'nemia watch does not take 2'));
  test('a flag it does not take', () => refused(WATCH_WORDS, ['--from'], 'nemia watch does not take --from'));
  test("a typo'd short flag is no cursor", () => refused(WATCH_WORDS, ['-L'], 'nemia watch does not take -L'));
  test('--cursor-file given nothing', () => refused(WATCH_WORDS, ['--cursor-file'], 'nemia watch --cursor-file takes the path'));
  test('--cursor-file twice', () =>
    refused(WATCH_WORDS, ['--cursor-file', 'a', '--cursor-file', 'b'], 'nemia watch takes --cursor-file once'));
  test('a cursor beside a cursor file', () =>
    refused(WATCH_WORDS, ['500', '--cursor-file', 'f'], 'not both', 'given 500', 'drop the 500', 'drop --cursor-file', 'delete the file'));
  test('a wake flag, retired: what to type for the lines that wait on a person', () =>
    refused(WATCH_WORDS, ['--wake-word=x'], 'no longer takes --wake-word', '-l waits=person'));
  test("-l given no label query: the forms, then every key of a feed line, in order, and a person's labels", () => {
    const read = readOf(WATCH_WORDS, ['-l', '--json']);
    assert.ok(typeof read === 'object' && 'refused' in read, JSON.stringify(read));
    for (const form of ['nemia watch -l takes', '-l <key>=<value>', '-l <key>!=<value>', '-l "<key> in (<a>,<b>)"'])
      assert.ok(read.refused.includes(form), `${read.refused} names ${form}`);
    assert.deepEqual(read.refused.split('The keys: ')[1]?.split(', '), [
      'run',
      'factory',
      'workflow',
      'step',
      'agent',
      'kind',
      'reason',
      'on',
      'via',
      'type',
      'waits',
      'source',
      'lifecycle',
      'decided',
      'and any label a person put',
    ]);
  });
});

describe('daemon log', () => {
  test('the position to read before, and how many lines', () =>
    assert.deepEqual(argsOf(DAEMON_LOG_WORDS, ['--before', '0a1b2c3d.40', '--limit', '20']), { before: '0a1b2c3d.40', limit: '20' }));
  test('REFUSED: two positions at once, each named, and a flag given twice', () => {
    refused(DAEMON_LOG_WORDS, ['--before', '0a1b2c3d.40', '--from', '0a1b2c3d.40'], '--before', '--from');
    refused(DAEMON_LOG_WORDS, ['--limit', '1', '--limit', '2'], '--limit');
  });
});

describe('programs log', () => {
  test('a program, the place to read and how many lines', () =>
    assert.deepEqual(argsOf(PROGRAMS_LOG_WORDS, ['mill', 'writer', '--before', '0a1b2c3d.1.40', '--limit', '20']), {
      factory: 'mill',
      program: 'writer',
      before: '0a1b2c3d.1.40',
      limit: '20',
    }));
  test('REFUSED: two places at once, each named', () => {
    refused(PROGRAMS_LOG_WORDS, ['mill', 'writer', '--attempt', '1', '--from', '0a1b2c3d.1.40'], '--attempt', '--from');
    refused(PROGRAMS_LOG_WORDS, ['mill', 'writer', '--before', 'a', '--from', 'b'], '--before', '--from');
  });
});
