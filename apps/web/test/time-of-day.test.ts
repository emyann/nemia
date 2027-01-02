/**
 * A time of day in words has one writer, `timeOfDay` (`ui/facts/timeOfDay`), on a 12-hour clock, and the board's source holds no
 * second one: no option that writes an hour (`hourCycle`, `hour12`, `hour:`, `timeStyle:`) outside the writer's file, and nothing
 * written as the browser's locale does (`toLocaleString(`, `toLocaleTimeString(`, `toLocaleDateString(`, whatever their arguments):
 * a whole instant is `instantWords`'s (`ui/facts/instant`). Every moment and date is written by date-fns, so no file of `src` builds
 * a formatter of its own (`Intl.DateTimeFormat`, with `new` or without), the writer's file included: no exemption. date-fns is the
 * one way left to write a moment, so the library itself is imported only in the four files that write one (`WRITERS`): that is what
 * holds the one-writer rule, which `OPTIONS` and `LOCALE` held between them while Intl was the only way. The calls that
 * write a number in a locale are `NUMBERS`, by file and count, each with its reason.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boardSources } from './ours.ts';
import { clockWord } from '../src/lib/quota.ts';
import { agoWords, whenWords } from '../src/lib/runWords.ts';
import { fireWord } from '../src/lib/schedules.ts';
import { timeOfDay } from 'ui/facts/timeOfDay';

const WEB = path.resolve(import.meta.dirname, '..');

/** The one file an hour is written in, from the board's root. */
export const WRITER = '../../packages/ui/src/facts/timeOfDay.ts';

/** The options that make a formatter write an hour: each is the writer's alone. */
export const OPTIONS: Record<string, RegExp> = {
  cycle: /(?<![\w.])hourCycle(?!\w)/g,
  twelve: /(?<![\w.])hour12(?!\w)/g,
  hour: /(?<![\w.'"`])hour\s*:/g,
  style: /(?<![\w.'"`])timeStyle\s*:/g,
};

/** The file a whole instant is written in, from the board's root: where a refusal sends a date written in a locale. */
export const INSTANT = '../../packages/ui/src/facts/instant.ts';

/** The calls that write in a locale, whatever their arguments: a date's writes its hour or its date as the browser does. */
export const LOCALE: Record<string, RegExp> = {
  whole: /\.toLocaleString\s*\(/g,
  time: /\.toLocaleTimeString\s*\(/g,
  date: /\.toLocaleDateString\s*\(/g,
};

/**
 * How the board no longer writes a date: a formatter of its own, called with `new` or without, which ECMA-402 allows either way.
 * Refused in every file of `src`, the writer's own included. `\b` keeps the types out (`Intl.DateTimeFormatOptions`), and the
 * lookbehind a name that merely ends in `Intl`.
 */
export const FORMATTERS: Record<string, RegExp> = {
  parts: /(?<!\w)Intl\.DateTimeFormat\b/g,
};

/**
 * The files date-fns is for, from the board's root: the one writer of an hour, the one writer of a whole instant,
 * the parts of a date they and the board compose, and the two that
 * decide a day beside them. Every moment and date the board shows is written in one of these five, so the library itself is theirs:
 * a sixth file that imports it is a second writer, which is what `LIBRARY` refuses. A file joins this list with its reason.
 */
export const WRITERS: readonly string[] = [
  WRITER,
  INSTANT,
  '../../packages/ui/src/facts/dateParts.ts',
  'src/lib/runWords.ts',
  'src/lib/quota.ts',
];

/**
 * How a second writer is spelled now the board is on date-fns: the library imported, by any of its names, anywhere but the writers'
 * files. `OPTIONS` and `LOCALE` caught every way to write an hour while Intl was the only way; date-fns's `format` is another,
 * and this is what holds the one-writer rule over it.
 */
export const LIBRARY: Record<string, RegExp> = {
  module: /['"](?:date-fns|@date-fns\/[\w.-]+)(?:\/[\w./-]+)?['"]/g,
};

/** What a pattern found in a text: the words written and where, as `line:column`. */
export interface Found {
  words: string;
  at: string;
}

/** Everything `families` find in `text`, in the order written. */
export function foundAt(text: string, families: Record<string, RegExp>) {
  return Object.values(families)
    .flatMap((family) => [...text.matchAll(family)])
    .sort((a, b) => a.index - b.index)
    .map((m) => {
      const before = text.slice(0, m.index).split('\n');
      return { words: m[0].replace(/\s+/g, ''), at: `${before.length}:${before.at(-1)!.length + 1}` };
    });
}

/** A file's calls that write a number in a locale: the file from the board's root, how many it holds, and why none is an instant. */
export interface Numbers {
  file: string;
  count: number;
  why: string;
}

/** The numbers written in a locale, each in its file alone. A call no entry counts is refused, and one that goes lowers its count. */
export const NUMBERS: Numbers[] = [
  {
    file: '../../packages/ui/src/parts/FilesFrame.tsx',
    count: 1,
    why: "a file's lines counted, a number grouped by thousands in English: no date, no hour",
  },
  { file: 'src/lib/skills.ts', count: 4, why: "a skill's token counts, each a number grouped by thousands in English: no date, no hour" },
  {
    file: 'src/lib/storageScan.ts',
    count: 1,
    why: 'the names a scan read or could not, a number grouped by thousands in English: no date, no hour',
  },
];

/** What is wrong in a file, by its rule: an hour option, a formatter, the library, or calls in a locale. */
export type Finding =
  | { rule: 'Hour' | 'Formatter' | 'Library'; file: string; at: string; words: string }
  | { rule: 'Locale'; file: string; ats: string[]; allowed: number };

/**
 * What is wrong in `files` (each a source text by its path from the board's root): an hour option outside `WRITER`; a formatter built by
 * hand in any file, `WRITER` included; date-fns imported outside `WRITERS`; a file with more calls that write in a locale than `numbers`
 * gives it; and an entry of `numbers` whose file holds fewer (`Locale`, with the `allowed` count).
 */
export function findings(files: Record<string, string>, numbers: Numbers[] = NUMBERS) {
  const at = (rule: 'Hour' | 'Formatter' | 'Library', file: string, text: string, families: Record<string, RegExp>) =>
    foundAt(text, families).map((found) => ({ rule, file, at: found.at, words: found.words }) satisfies Finding);
  const options = Object.entries(files)
    .filter(([file]) => file !== WRITER)
    .flatMap(([file, text]) => at('Hour', file, text, OPTIONS));
  const formatters = Object.entries(files).flatMap(([file, text]) => at('Formatter', file, text, FORMATTERS));
  const library = Object.entries(files)
    .filter(([file]) => !WRITERS.includes(file))
    .flatMap(([file, text]) => at('Library', file, text, LIBRARY));
  const names = [...new Set([...Object.keys(files), ...numbers.map((n) => n.file)])].sort();
  const locale = names.flatMap((file) => {
    const found = foundAt(files[file] ?? '', LOCALE);
    const allowed = numbers.find((n) => n.file === file)?.count ?? 0;
    return found.length === allowed ? [] : [{ rule: 'Locale', file, ats: found.map((f) => f.at), allowed } satisfies Finding];
  });
  return [...options, ...formatters, ...library, ...locale] satisfies Finding[];
}

/**
 * A finding as the sentence a failing run prints: where it is and what to do instead.
 * @param finding What the guard found.
 */
export function worded(finding: Finding) {
  const where = finding.rule === 'Locale' ? finding.file : `${finding.file}:${finding.at} (${finding.words})`;
  switch (finding.rule) {
    case 'Hour':
      return `${where} writes an hour: take the time from timeOfDay (${WRITER})`;
    case 'Formatter':
      return `${where} writes a date: format it with date-fns (format, isSameDay, isSameYear)`;
    case 'Library':
      return `${where} writes a moment of its own: take the time from timeOfDay (${WRITER}), or a whole instant from instantWords (${INSTANT})`;
    case 'Locale':
      return finding.ats.length > finding.allowed
        ? `${where} writes ${finding.ats.length} times in a locale (${finding.ats.join(', ')}), NUMBERS gives it ${finding.allowed}: write an instant with instantWords (${INSTANT}), or name a number's call in NUMBERS`
        : `${where} writes ${finding.ats.length} times in a locale, NUMBERS says ${finding.allowed}: lower the list`;
  }
}

/** Every `.ts` and `.tsx` of `root`'s `src` outside the kit, as its text by its path from `root`. */
function sources(root: string) {
  return Object.fromEntries(
    boardSources(root)
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8')]),
  );
}

describe('timeOfDay and the words that say a time: a 12-hour clock, from the one writer, each word deciding its own day', () => {
  test('a time of day is written on a 12-hour clock: the hour with no leading zero, a plain space, AM or PM', () => {
    assert.equal(timeOfDay(new Date('2026-10-12T09:05:00Z'), 'UTC'), '9:05 AM', 'a morning');
    assert.equal(timeOfDay(new Date('2026-10-12T12:00:00Z'), 'UTC'), '12:00 PM', 'noon');
    assert.equal(timeOfDay(new Date('2026-10-12T00:05:00Z'), 'UTC'), '12:05 AM', 'after midnight');
    assert.equal(timeOfDay(new Date('2026-10-12T13:11:00Z'), 'UTC'), '1:11 PM', 'a single-digit hour of the afternoon');
    assert.equal(timeOfDay(new Date('2026-10-12T13:11:00Z'), 'Asia/Tokyo'), '10:11 PM', 'the same instant where the person is');
    assert.equal(timeOfDay(new Date('2026-10-12T23:59:00Z'), 'UTC'), '11:59 PM', 'the last minute of a day');
    assert.doesNotMatch(timeOfDay(new Date('2026-10-12T13:11:00Z'), 'UTC'), /[^\d: APM]/, 'no narrow space before the period');
  });
  test('every word that says a time takes it from the one writer, and decides its own day beside it', () => {
    const now = new Date('2026-10-12T15:00:00Z');
    const at = new Date('2026-10-12T13:11:00Z');
    assert.equal(clockWord(at, now, 'UTC'), '1:11 PM', 'the same day');
    assert.equal(clockWord(new Date('2026-10-13T02:00:00Z'), now, 'UTC'), 'Tue 2:00 AM', 'another day, by its weekday');
    assert.equal(whenWords(at, now, 'UTC'), '1:11 PM');
    assert.equal(whenWords(new Date('2026-10-11T13:11:00Z'), now, 'UTC'), '11 Oct 1:11 PM', 'another day, by its date');
    assert.equal(agoWords(at, now), '2 hours ago', 'a distance has no zone to take, and so takes none');
    assert.equal(whenWords(new Date('2025-12-31T13:11:00Z'), now, 'UTC'), '31 Dec 2025', 'the runs page drops the time in another year');
    assert.equal(fireWord(new Date('2026-10-20T12:00:00Z'), now, 'UTC'), '20 Oct 12:00 PM', "a far fire, in the runs page's order");
    assert.equal(
      fireWord(new Date('2027-01-01T09:00:00Z'), now, 'UTC'),
      '1 Jan 2027, 9:00 AM',
      'a fire in another year keeps its time, after a comma',
    );
  });
});

describe("REFUSED, refusals: a second writer of an hour, a formatter, date-fns or a locale outside their files, each on a fixture, then on the board's source", () => {
  test('REFUSED: a second writer of an hour, by each way one is written, and never the writer itself', () => {
    const second = (text: string) => findings({ 'src/lib/x.ts': text }, []);
    assert.deepEqual(second("new Intl.DateTimeFormat(undefined, { hour: '2-digit', hourCycle: 'h23' }).format(at)"), [
      { rule: 'Hour', file: 'src/lib/x.ts', at: '1:38', words: 'hour:' },
      { rule: 'Hour', file: 'src/lib/x.ts', at: '1:55', words: 'hourCycle' },
      { rule: 'Formatter', file: 'src/lib/x.ts', at: '1:5', words: 'Intl.DateTimeFormat' },
    ]);
    assert.equal(second('const o = {\n  hour12:\n    true };').length, 1, 'an option broken across lines');
    assert.deepEqual(
      second('const o = {\n  hour\n    : "numeric" };'),
      [{ rule: 'Hour', file: 'src/lib/x.ts', at: '2:3', words: 'hour:' }],
      'named where it starts',
    );
    assert.equal(second("new Intl.DateTimeFormat('en', { timeStyle: 'short' })").length, 2, 'a time style, and the formatter it sits in');
    assert.equal(
      second("of('hour'); const perHour = 3; rate.hour; type T = { hours: number }").length,
      0,
      'a word that only holds the name',
    );
    assert.equal(findings({ [WRITER]: 'const o = { hour: "numeric", hour12: true };' }, []).length, 0, 'the writer may name an hour');
  });
  test("REFUSED: a date formatted outside date-fns, called with `new` or without, in the writers' files too", () => {
    const built = (text: string) => findings({ 'src/lib/x.ts': text }, []);
    assert.deepEqual(built("Intl.DateTimeFormat('en-US', { month: 'short' }).format(at)"), [
      { rule: 'Formatter', file: 'src/lib/x.ts', at: '1:1', words: 'Intl.DateTimeFormat' },
    ]);
    assert.equal(built("new Intl.DateTimeFormat('en-US').format(at)").length, 1, 'constructed with new');
    assert.equal(built('globalThis.Intl.DateTimeFormat()').length, 1, 'reached off globalThis');
    assert.deepEqual(
      findings({ [WRITER]: "Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: true }).format(at)" }, []),
      [{ rule: 'Formatter', file: WRITER, at: '1:1', words: 'Intl.DateTimeFormat' }],
      'the family has no exemption, so a second writer of an hour cannot slip back into the one writer, where OPTIONS does not look',
    );
    assert.equal(built('let o: Intl.DateTimeFormatOptions; const DateTimeFormatOf = 1;').length, 0, 'a type, and a word holding the name');
    assert.equal(built('const n = new Intl.NumberFormat("en"); const i = MyIntl.DateTimeFormat;').length, 0, 'a number, and another name');
  });
  test('REFUSED: date-fns imported outside the four files that write a moment, and never inside them', () => {
    const other = (text: string) => findings({ 'src/components/Turns.tsx': text }, []);
    assert.deepEqual(other("import { format } from 'date-fns';"), [
      { rule: 'Library', file: 'src/components/Turns.tsx', at: '1:24', words: "'date-fns'" },
    ]);
    assert.equal(other('import { tz } from "@date-fns/tz";').length, 1, 'the time zone package, in double quotes');
    assert.equal(other("const { format } = await import('date-fns');").length, 1, 'imported for its value');
    assert.equal(other("import { format } from 'date-fns/format';").length, 1, 'by a subpath');
    assert.equal(other('const dateFns = 1; // date-fns in a word and `date-fns` in a backtick').length, 0, 'the name unquoted');
    for (const file of WRITERS)
      assert.equal(
        findings({ [file]: "import { format, isSameDay, isSameYear } from 'date-fns';\nimport { tz } from '@date-fns/tz';" }, []).length,
        0,
        `${file} writes a moment, so the library is its own`,
      );
  });
  test('REFUSED: anything written as the locale does, a date with a locale and no options too, and a number until the list names it', () => {
    const written = (text: string) => findings({ 'src/lib/x.ts': text }, []);
    assert.deepEqual(written('new Date(iso).toLocaleString()'), [{ rule: 'Locale', file: 'src/lib/x.ts', ats: ['1:14'], allowed: 0 }]);
    assert.equal(written("new Date(iso).toLocaleString('en-GB')").length, 1, 'a date with a locale and no options writes an hour');
    assert.equal(written('new Date(iso).toLocaleString(undefined)').length, 1, 'with no locale of its own');
    assert.equal(written('at.toLocaleDateString()').length, 1, 'a date alone');
    assert.equal(written("at.toLocaleTimeString([], { minute: '2-digit' })").length, 1, 'a time in the locale');
    assert.equal(written('at.toLocaleTimeString\n  ()').length, 1, 'broken before its parenthesis');
    assert.equal(written('at.toLocaleString\n  (\n  "en-GB")').length, 1, 'broken around its argument');
    assert.equal(written("count.toLocaleString('en')").length, 1, 'a number, which the guard cannot tell from a date');
    const named: Numbers[] = [{ file: 'src/lib/x.ts', count: 1, why: 'a fixture' }];
    assert.equal(findings({ 'src/lib/x.ts': "count.toLocaleString('en')" }, named).length, 0, 'and none once the list names its file');
    assert.equal(written('const toLocaleStringOf = 1; at.toISOString()').length, 0, 'a word that only holds the name');
  });
  test('REFUSED: one more call in a locale than the list gives a file, and a list left loose', () => {
    const numbers: Numbers[] = [{ file: 'src/a.tsx', count: 1, why: 'a fixture' }];
    const one = "count.toLocaleString('en')";
    assert.equal(findings({ 'src/a.tsx': one }, numbers).length, 0, 'the one it is given');
    assert.deepEqual(findings({ 'src/a.tsx': `${one}\nnew Date(iso).toLocaleString()` }, numbers), [
      { rule: 'Locale', file: 'src/a.tsx', ats: ['1:6', '2:14'], allowed: 1 },
    ]);
    assert.deepEqual(findings({ 'src/a.tsx': '' }, numbers), [{ rule: 'Locale', file: 'src/a.tsx', ats: [], allowed: 1 }]);
    assert.equal(findings({}, numbers).length, 1, 'a file that is gone holds none');
    assert.equal(findings({ 'src/a.tsx': one, 'src/b.tsx': one }, numbers).length, 1, 'the list is by file: another file is given none');
  });
  test("the board's source has one writer of an hour, and writes nothing in a locale but the numbers the list names", () => {
    const files = sources(WEB);
    assert.ok(Object.keys(files).length > 100, `the source is read: ${Object.keys(files).length} files`);
    assert.ok(files[WRITER]?.includes('export function timeOfDay('), `${WRITER} is read, and holds the one writer of an hour`);
    assert.ok(files[WRITER]?.includes("from 'date-fns'"), `${WRITER} writes its hour with date-fns`);
    assert.ok(files[INSTANT]?.includes('export function instantWords('), `${INSTANT} is read, and holds the writer of an instant`);
    assert.equal(
      NUMBERS.every((n) => n.why.trim()),
      true,
      'every number written in a locale says why',
    );
    const wrong = findings(files);
    assert.equal(wrong.length, 0, wrong.map(worded).join('\n'));
    const back = findings({
      ...files,
      'src/components/step/StepFacts.tsx': `${files['src/components/step/StepFacts.tsx']}\nnew Date(iso).toLocaleString();\n`,
    });
    assert.deepEqual(
      back.map(({ rule, file }) => [rule, file]),
      [['Locale', 'src/components/step/StepFacts.tsx']],
      'a toLocaleString() written back is refused',
    );
    const built = findings({
      ...files,
      'src/components/step/StepFacts.tsx': `${files['src/components/step/StepFacts.tsx']}\nIntl.DateTimeFormat('en-US').format(d);\n`,
    });
    assert.deepEqual(
      built.map(({ rule, file }) => [rule, file]),
      [['Formatter', 'src/components/step/StepFacts.tsx']],
      'a formatter written back',
    );
    assert.equal(built[0]?.rule === 'Formatter' && built[0].words, 'Intl.DateTimeFormat');
    const took = findings({
      ...files,
      'src/components/step/StepFacts.tsx': `import { format } from 'date-fns';\n${files['src/components/step/StepFacts.tsx']}`,
    });
    assert.deepEqual(
      took,
      [{ rule: 'Library', file: 'src/components/step/StepFacts.tsx', at: '1:24', words: "'date-fns'" }],
      'the library taken up',
    );
    assert.ok(
      WRITERS.every((file) => files[file]?.length),
      `every file of WRITERS is read: ${WRITERS.join(', ')}`,
    );
  });
});
