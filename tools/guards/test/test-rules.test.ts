/**
 * The four rules about how a test is written that a machine can check, so that none is prose (root `CLAUDE.md`, *Rules the code
 * keeps*: "**Prose is not a constraint.** If the packages need an agent to do something, the machinery refuses the alternative").
 * Each is stated for the engineer in `packages/templates/sdlc/skills/implement-a-change/SKILL.md`, step 2, and looked for by the
 * reviewer in `packages/templates/sdlc/agents/agora/instructions.md`, step 5; here they are held.
 *
 * - **A refusal's words are nobody's to check** — root `CLAUDE.md` says it already: "what a refusal is thrown as and the exit code it
 *   carries are refused when they are wrong, its words are nobody's to check". `pinnedWords` finds an assertion over what the code
 *   said — a `message`, a `stderr`, the reason it gives — whose expected value is a whole sentence: a string or a pattern of
 *   `SENTENCE` characters or more holding two spaces or more, of what is not an error's `message` (a `stderr`, a `why`, `words`). Such
 *   an assertion owns the sentence: the day it is made clearer the test fails, and nothing about the behaviour changed.
 * - **A refusal's message is matched at no length.** `refusalWords` finds an error's `message` matched against words, however short: a
 *   pattern or a `message` an `assert.throws` or `assert.rejects` expects, and any other read of an error's `.message`, in place or by a
 *   helper. `packages/objects/CLAUDE.md` says it: "A caller switches on `reason` and `causes[0].reason`, never on `message`". A line is
 *   in one rule only: `pinnedWords` leaves out what this finds.
 * - **A shipped default is not waited out.** `waitedOut` finds an assertion that floors a measured duration at a bound the shipped
 *   code owns — `assert.ok(waited >= FEED_LOCK_WAIT_MS)` — which buys a second of proof with a second of every pass. The bound is
 *   shortened at the seam the code gives for it instead, and the floor measured there.
 * - **An api test's stand-ins are its own.** `sharedStandIns` finds a `testPlace()` or `testEngine()` made at a file's head, outside
 *   any test, which every test of the file then shares, so one can pass only because of the test before it; `eachTest(testPlace)`
 *   (`apps/api/test/placed.ts`) makes one per test. Held over `apps/api` alone, with no baseline: none is left there.
 *
 * Each rule is a pure function over one test file's source text, proven first on planted sources it must refuse and must not, then
 * swept over every test file of the repository and every helper module under a `test/` (`isTestSource`), since a helper that takes an
 * error's message is where the words are matched. A pinned sentence or a matched message still held is counted per file, in its own
 * record of `test/test-rules.baseline.ts`: the
 * sweep refuses a file the baseline does not name, a count that has grown, and an entry whose lines are gone, so the list only shrinks.
 * The ~1,760 assertions that pinned a sentence could not be unpinned in the run that wrote this rule, nor the lines that match a
 * message in the
 * run that wrote the second; a baseline made them a debt a later card walks down, where a lint rule could only be switched off. A floor
 * at a shipped bound has no baseline: none is left.
 *
 * Each source is read with its comments blanked by tsrs's scanner (`withoutComments` of `test-kit/imports`), never a lexer of
 * this file's: a hand-written one once blanked the code after a `//` in a string, and every assertion it held passed the sweep unread.
 * The test files are git's list (`files` of `test-kit/repo`), less what `.gitattributes` marks another project's or generated (`ours`).
 *
 * The test reads files outside this package, as `claude-md-cites.test.ts` does: after a change to a test anywhere, `npx turbo run
 * test --force`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { files, ours, REPO } from 'test-kit/repo';
import { withoutComments } from 'test-kit/imports';
import { PINNED_WORDS, REFUSAL_WORDS } from './test-rules.baseline.ts';

/**
 * The one file no sweep reads: this one. Its planted sources are the fixtures of the rules, so a sentence expected in one
 * of them is the rule being proven and not a debt — as `root-given.test.ts` lets the root's own service hold a root.
 */
const ALLOWED = ['tools/guards/test/test-rules.test.ts'];

/**
 * Whether the sweeps read `file`: a test file wherever it stands, and every `.ts` under a `test/` folder, a helper or a fixture.
 * @param file a path from the repository's root
 */
const isTestSource = (file: string) => /\.test\.tsx?$|(?:^|\/)test\/.*\.ts$/.test(file);

/** Every test file and test helper of the repository but this file, by its path from the root. */
const testFiles = () =>
  files()
    .filter((f) => isTestSource(f) && !ALLOWED.includes(f) && ours(f) && fs.existsSync(path.join(REPO, f)))
    .sort();

/**
 * The text of the call whose `(` stands at `open`, to the `)` that closes it, or `undefined` where none does. A call and not a line:
 * an assertion wraps over as many lines as the formatter likes, and a slice that ended at the line break would read the expected
 * value of a one-line assertion and nothing else — an assertion of absence passing for nothing.
 */
const callAt = (clean: string, open: number) => {
  let depth = 0;
  for (let i = open; i < clean.length; i++) {
    const c = clean[i];
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) return clean.slice(open, i + 1);
    }
  }
  return undefined;
};

/**
 * Each assertion of `clean`, as the text of its call: `assert(…)`, one of its verbs, and a `.includes(…)` of an expected value.
 * `refusal` marks an `assert.throws` or an `assert.rejects`, whose subject is the error by construction; `verb` names the head:
 * `assert` for a bare call, a verb of `assert`, or `includes`.
 */
const assertions = (clean: string) => {
  const heads =
    /\bassert(?:\.(equal|strictEqual|deepEqual|deepStrictEqual|match|doesNotMatch|notEqual|ok|throws|rejects))?\s*\(|\.includes\s*\(/g;
  const found: Array<{ at: number; call: string; refusal: boolean; verb: string }> = [];
  for (const m of clean.matchAll(heads)) {
    const open = clean.indexOf('(', m.index + m[0].length - 1);
    const call = callAt(clean, open);
    if (call !== undefined) {
      const verb = m[1] ?? (m[0].startsWith('.') ? 'includes' : 'assert');
      found.push({ at: open, call, refusal: verb === 'throws' || verb === 'rejects', verb });
    }
  }
  return found;
};

/** How long an expected value has to be to be a whole sentence rather than a word the behaviour turns on. */
export const SENTENCE = 60;

/**
 * What the code said, as this repository names it: the words of a refusal (`message`), what a process wrote (`stderr`), the reason a
 * verb gives (`why`, `cause`, `words`) and the refusal itself. Read of the assertion's subject with its literals blanked, so the
 * expected sentence cannot name itself. An assertion whose subject names none of these is asserting something other than what the
 * code said — a path, a page's heading, a brief the test wrote itself — and the rule is not about those.
 */
const SAID = /\b(?:message|stderr|refus\w*|why|words|cause|error\w*|Error|err)\b/;

/**
 * Every string and every pattern `text` holds as a literal, with where it begins: the three quotes and a regular expression. A
 * template holding a `${…}` is left out — what it expects is not a sentence this file fixes — and so is a class of a pattern
 * (`[^\n]`), which carries no sentence either.
 */
const LITERALS = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\$]|\\.|\$(?!\{))*)`|\/((?:[^/\\\n[]|\\.|\[[^\]\n]*\])+)\//g;

/**
 * The assertion `call`'s own expression, its literals blanked: what it is asserting *about*. Read without them because a sentence
 * that happens to hold the word `refused` would otherwise name itself as what the code said.
 */
const subjectOf = (call: string) => call.replace(LITERALS, (found) => found.replace(/[^\n]/g, ' '));

/**
 * Where each argument of the call `call` begins and ends, in the call's own text: what is run, what is expected of it, and the
 * assertion's own words, in the order written. Read on the call with its literals blanked, so a comma or a bracket inside a sentence
 * divides nothing. A trailing comma makes no argument.
 * @param call the text of one call, from its `(` to the `)` that closes it, as `callAt` gives it
 */
const argsOf = (call: string) => {
  const blank = subjectOf(call);
  const commas: number[] = [];
  let depth = 0;
  for (let i = 0; i < blank.length; i++) {
    const c = blank[i];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ',' && depth === 1) commas.push(i);
  }
  const ends = [...commas, blank.length - 1];
  const args = ends.map((to, i) => ({ from: i === 0 ? 1 : commas[i - 1] + 1, to }));
  return args.filter((a) => call.slice(a.from, a.to).trim() !== '');
};

/** A range of the comment-blanked text of a test file, from where it begins to where it ends. */
type Range = { from: number; to: number };

/** A receiver spelled as an error: the names this repository gives one in a test, and any name that ends as an error type's does. */
const ERROR_NAME = /^(?:e|err|error|refusal|refused|body)$|(?:Error|Refusal|Refused)$/;

/** A type that is an error's: `Error`, a type ending in `Error`, `Refusal` or `Refused`, and the api's `Status`. */
const ERROR_TYPE = /^(?:Status|(?:[\w$]+\.)*[\w$]*(?:Error|Refusal|Refused))$/;

/**
 * Where an assertion's own words begin, by the index of its argument: what `assert.<verb>` takes after the value it expects, so a
 * `message` there says why the assertion failed and is matched against nothing.
 */
const OWN_WORDS_FROM: Readonly<Record<string, number>> = {
  assert: 1,
  ok: 1,
  equal: 2,
  strictEqual: 2,
  deepEqual: 2,
  deepStrictEqual: 2,
  notEqual: 2,
  match: 2,
  doesNotMatch: 2,
  throws: 2,
  rejects: 2,
};

/**
 * Whether the second argument of an `assert.throws` or `assert.rejects` matches words of the error by its own shape: a pattern, or
 * an object holding a `message`. A string is left out, which Node takes as the assertion's own message and not as something to
 * match, and so is a class, an object of codes and a helper call, whose body is what counts. A function is decided by the reads of
 * `.message` it holds (`refusalSpots`).
 * @param raw the argument as written
 */
const expectsWords = (raw: string) => {
  if (/^\/|^new\s+RegExp\s*\(/.test(raw)) return true;
  return raw.startsWith('{') && /[{,]\s*['"]?message['"]?\s*[:,}]/.test(raw);
};

/**
 * The names `clean` declares as an error: a name annotated with an error type, as a variable or a parameter, and a name initialised
 * by a cast to one (`const caught = thrown as ParseError`).
 */
const declaredErrors = (clean: string) => {
  const names = new Set<string>();
  for (const m of clean.matchAll(/([A-Za-z_$][\w$]*)\??\s*:\s*[(\s]*([A-Za-z_$][\w$.]*)/g)) {
    if (ERROR_TYPE.test(m[2])) names.add(m[1]);
  }
  for (const m of clean.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=[^;\n]*?\bas\s+([A-Za-z_$][\w$.]*)/g)) {
    if (ERROR_TYPE.test(m[2])) names.add(m[1]);
  }
  return names;
};

/**
 * Whether the `)` at `close` ends a parenthesised cast to an error type: `(x as Error)`.
 */
const castToError = (clean: string, close: number) => {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (clean[i] === ')') depth++;
    else if (clean[i] === '(') {
      depth--;
      if (depth === 0) {
        const cast = /\bas\s+([A-Za-z_$][\w$.]*)\s*$/.exec(clean.slice(i + 1, close));
        return cast !== null && ERROR_TYPE.test(cast[1]);
      }
    }
  }
  return false;
};

/** Whether the index `at` of `clean` stands inside the `${…}` of a template. */
const inTemplate = (clean: string, at: number) => {
  const open = clean.lastIndexOf('${', at);
  if (open < 0) return false;
  let depth = 1;
  for (let i = open + 2; i < at; i++) {
    if (clean[i] === '{') depth++;
    else if (clean[i] === '}' && --depth === 0) return false;
  }
  return true;
};

/**
 * `clean` with the text of each string, template and pattern it holds blanked, as a scanner reads them: a quote opens a string
 * that ends at its mate, a template's `${…}` is code again, and a `/` after an operator or an opening bracket opens a pattern.
 * A `.message` quoted in a string is no read of one, and the blank keeps every index and line break.
 * @param clean a test file's source, its comments blanked
 */
const withoutLiterals = (clean: string) => {
  const out = clean.split('');
  const blank = (from: number, to: number) => {
    for (let i = from; i < to; i++) if (out[i] !== '\n') out[i] = ' ';
  };
  const stack: Array<{ depth: number }> = [];
  let depth = 0;
  let last = '';
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < clean.length && clean[j] !== c && clean[j] !== '\n') j += clean[j] === '\\' ? 2 : 1;
      blank(i + 1, j);
      i = j;
      last = c;
    } else if (c === '`' || (c === '}' && stack.length && depth === stack[stack.length - 1].depth)) {
      if (c === '}') stack.pop();
      let j = i + 1;
      while (j < clean.length && clean[j] !== '`' && !(clean[j] === '$' && clean[j + 1] === '{')) j += clean[j] === '\\' ? 2 : 1;
      blank(i + 1, j);
      if (clean[j] === '$') {
        stack.push({ depth });
        i = j + 1;
      } else i = j;
      last = c;
    } else if (c === '/' && (last === '' || '(,=:[!&|?{};'.includes(last))) {
      let j = i + 1;
      let cls = false;
      while (j < clean.length && clean[j] !== '\n' && (cls || clean[j] !== '/')) {
        if (clean[j] === '[') cls = true;
        else if (clean[j] === ']') cls = false;
        j += clean[j] === '\\' ? 2 : 1;
      }
      blank(i + 1, j);
      i = j;
      last = '/';
    } else {
      if (c === '{') depth++;
      else if (c === '}') depth--;
      if (!/\s/.test(c)) last = c;
    }
  }
  return out.join('');
};

/**
 * Where `clean` matches an error's message against words, as ranges of it: the expectation of each `assert.throws` or
 * `assert.rejects` that is a pattern or a `message`, or a function holding a counted read (A), and each other read of a `message`
 * whose receiver is an error (B) — wherever it goes, since a helper that returns it, or takes it as a parameter, is where the words
 * are matched.
 *
 * An error is read from the syntax: a receiver spelled as one (`ERROR_NAME`), a name declared as one, or a parenthesised cast to one;
 * inside a function a throws expects, any receiver is the error. A step's, a say's or a transcript's `message` is none. A read is
 * counted unless it is the assertion's own words, a `typeof`, a `.length`, the presence check `assert.ok(x.message)`, or inside a
 * template's `${…}`; the text is read with its literals blanked, so a `.message` quoted in a string is none. A read inside an A range
 * is its spot's, so one assertion is one spot.
 */
const refusalSpots = (clean: string) => {
  const text = withoutLiterals(clean);
  const spots: Range[] = [];
  const left: Range[] = [];
  const functions: Range[] = [];
  for (const { at, call, verb } of assertions(clean)) {
    const args = argsOf(call);
    const blank = subjectOf(call);
    const place = (a: { from: number; to: number }) => ({ from: at + a.from, to: at + a.to });
    const own = OWN_WORDS_FROM[verb];
    if (own !== undefined) for (const a of args.slice(own)) left.push(place(a));
    const first = args[0];
    if ((verb === 'ok' || verb === 'assert') && first && /^[\w$.?[\]]+\.message$/.test(blank.slice(first.from, first.to).trim()))
      left.push(place(first));
    const expected = args[1];
    if (!(verb === 'throws' || verb === 'rejects') || !expected) continue;
    const raw = call.slice(expected.from, expected.to);
    const range = place(expected);
    range.from += raw.length - raw.trimStart().length;
    if (expectsWords(raw.trim())) spots.push(range);
    else if (/=>|\bfunction\b/.test(blank.slice(expected.from, expected.to))) functions.push(range);
  }
  const names = declaredErrors(clean);
  const reads = /([A-Za-z_$][\w$]*|\))\s*\??\.\s*message(?![\w$])(?!\s*\()/g;
  const within = (ranges: Range[], at: number) => ranges.find((r) => at >= r.from && at < r.to);
  const found: Array<{ from: number; to: number; error: boolean }> = [];
  for (const m of text.matchAll(reads)) {
    const end = m.index + m[0].length;
    const from = end - 'message'.length;
    if (within(spots, from) || within(left, from)) continue;
    if (/\btypeof\s+[\w$.?]*$/.test(text.slice(Math.max(0, from - 80), from))) continue;
    if (/^\s*\??\.\s*length\b/.test(text.slice(end))) continue;
    if (inTemplate(text, from)) continue;
    const receiver = m[1];
    const error = receiver === ')' ? castToError(text, m.index) : ERROR_NAME.test(receiver) || names.has(receiver);
    found.push({ from, to: end, error });
  }
  const counted = new Set<Range>();
  for (const read of found) {
    const fn = within(functions, read.from);
    if (fn) counted.add(fn);
    else if (read.error) spots.push(read);
  }
  return [...spots, ...counted];
};

/**
 * Each line of `text` that matches an error's message against words, at any length, by its line and the line's own words: a pattern,
 * a `message` or a function an `assert.throws` or `assert.rejects` expects, and any other read of the `message` of an error —
 * `err.message.includes(…)`, `assert.equal(e.message, words)`, `return body.message` in a helper, a `...facts` handed to one. A
 * string expected of a throws is not it: Node takes it as the assertion's own message. A code (`{ reason: 'NotFound' }`) and a field
 * are not it either; what the test asserts is the reason, its causes and its details, never the message.
 *
 * One line, one entry, and no line is also one of `pinnedWords`, which leaves out what this finds.
 * @param text a test file's source
 */
export const refusalWords = (text: string) => {
  const clean = withoutComments(text);
  const lines = clean.split('\n');
  const found = new Set<number>();
  for (const { from } of refusalSpots(clean)) found.add(clean.slice(0, from).split('\n').length);
  return [...found]
    .sort((a, b) => a - b)
    .map((line) => `${line}: an error's message matched against words — ${lines[line - 1].trim().slice(0, 60)}`);
};

/**
 * Each line of `text` whose assertion over what the code said expects a whole sentence, by its line and the sentence's opening
 * words. An expected value counts when it is a literal of `SENTENCE` characters or more holding two spaces or more: an escape of a
 * line break, a tab or a space counts as the space it is, so a sentence a formatter broke across two lines of source is one
 * sentence here.
 *
 * One line, one entry: an `assert.deepEqual` of three sentences on one line is one line to unpin. So the count per file is the lines
 * that have to change, which is what makes the baseline's falling a measure of the work.
 */
export const pinnedWords = (text: string) => {
  const clean = withoutComments(text);
  const lineAt = (index: number) => clean.slice(0, index).split('\n').length;
  const found = new Map<number, string>();
  const spots = refusalSpots(clean);
  for (const { at, call, refusal } of assertions(clean)) {
    if (spots.some((spot) => spot.from < at + call.length && spot.to > at)) continue;
    const expected = refusal ? argsOf(call)[1] : SAID.test(subjectOf(call)) ? { from: 0, to: call.length } : undefined;
    if (!expected) continue;
    const scope = call.slice(expected.from, expected.to);
    for (const m of scope.matchAll(LITERALS)) {
      const body = m[1] ?? m[2] ?? m[3] ?? m[4];
      if (body === undefined) continue;
      const words = body.replace(/\\[nstr]/g, ' ');
      if (words.length < SENTENCE || (words.match(/ /g)?.length ?? 0) < 2) continue;
      const line = lineAt(at + expected.from + m.index);
      if (!found.has(line)) found.set(line, `${line}: a whole sentence expected of what the code said — ${body.slice(0, 60)}`);
    }
  }
  return [...found.keys()].sort((a, b) => a - b).map((line) => found.get(line) as string);
};

/**
 * The bounds in milliseconds `clean` imports from a module of a package's `src`: a name of capitals, digits and underscores whose
 * last two letters are those of a millisecond, which is how this repository names every shipped bound on a length of time. A bound
 * the test declares itself — `const SHORT_MS = 200` — is not one of them, and a floor at it is the rule's own answer rather than what
 * it refuses; so is a shipped constant that is no duration (`HEADER_BYTES`), which nothing waits for. Whether the bound is a second or
 * a tenth of one the text does not say, and the rule does not ask: a floor at a bound the shipped code owns is paid for by every pass
 * whatever its value, and the answer — shorten it at the code's own seam — is the same either way.
 */
const shippedBounds = (clean: string) => {
  const names = new Set<string>();
  for (const m of clean.matchAll(/^[ \t]*import\s*(?:type\s+)?\{([\s\S]*?)\}\s*from\s*['"]([^'"]*)['"]/gm)) {
    if (!/(?:^|\/)src\//.test(m[2])) continue;
    for (const part of m[1].split(',')) {
      const name = part
        .trim()
        .split(/\s+as\s+/)
        .pop()
        ?.trim();
      if (name && /^[A-Z][A-Z0-9_]*_MS$/.test(name)) names.add(name);
    }
  }
  return [...names];
};

/**
 * Each line of `text` that floors a measured duration at a bound the shipped code owns, by its line and the comparison's own words:
 * `assert.ok(waited >= FEED_LOCK_WAIT_MS)`, and the same with the bound on the left. Such a test cannot pass in less than the bound,
 * so the bound is what every pass pays for it.
 *
 * A ceiling is not it — `assert.ok(ms < SPAWN_WAIT_MS + 3_000)` says the pass went on without waiting, which is the rule's own
 * answer — nor is a floor against a bound the test itself declares, nor a wait on an event (`until`), nor a test marked `WAITED`,
 * which carries node's per-test timeout and measures no waiting at all.
 */
export const waitedOut = (text: string) => {
  const clean = withoutComments(text);
  const bounds = shippedBounds(clean);
  if (!bounds.length) return [];
  const lineAt = (index: number) => clean.slice(0, index).split('\n').length;
  const bound = `(?:${bounds.join('|')})`;
  const floor = new RegExp(String.raw`(?<![\w$.])([a-z]\w*)\s*>=\s*${bound}(?![\w$])|(?<![\w$.])${bound}\s*<=\s*([a-z]\w*)(?![\w$])`, 'g');
  const found = new Map<number, string>();
  for (const { at, call } of assertions(clean)) {
    for (const m of call.matchAll(floor)) {
      const line = lineAt(at + m.index);
      if (!found.has(line)) found.set(line, `${line}: a floor at a bound the shipped code owns — ${m[0].trim()}`);
    }
  }
  return [...found.keys()].sort((a, b) => a - b).map((line) => found.get(line) as string);
};

/**
 * Each line of `text` that makes a `testPlace()` or `testEngine()` at the file's head: a call to either at a line's first column,
 * outside every test and helper, whose stand-in every test of the file would share. `eachTest(testPlace)` names the maker without
 * calling it, and a call inside a test or a helper is indented.
 */
export const sharedStandIns = (text: string) => {
  const clean = withoutComments(text);
  const found: string[] = [];
  clean.split('\n').forEach((line, i) => {
    if (/^\S/.test(line) && /(?<![\w$.])(?:testPlace|testEngine)\s*\(/.test(line)) found.push(`${i + 1}: ${line.trim()}`);
  });
  return found;
};

test("REFUSED: a stand-in made at a test file's head is found; one made per test, or inside a test, is not", () => {
  const head = "import { testPlace } from 'agent-orchestrator/testing';\n";
  assert.deepEqual(sharedStandIns(`${head}const stand = testPlace();\n`), ['2: const stand = testPlace();']);
  assert.deepEqual(sharedStandIns(`${head}const stand = eachTest(testPlace);\n`), [], 'one per test');
  assert.deepEqual(sharedStandIns(`${head}test('x', () => {\n  const stand = testPlace();\n});\n`), [], 'one inside a test');
  assert.deepEqual(sharedStandIns(`${head}/** const stand = testPlace(); */\n`), [], 'one quoted in a comment');
});

test('REFUSED: an assertion that expects a whole sentence of what the code said is found, however it is written', () => {
  const sentence = 'the `check` of a step that is a gate is refused: a gate has no check to run';
  assert.deepEqual(pinnedWords(`assert.equal(stderr, '${sentence}');\n`), [
    `1: a whole sentence expected of what the code said — ${sentence.slice(0, 60)}`,
  ]);
  assert.equal(pinnedWords(`assert.deepEqual(refusals, ['${sentence}']);\n`).length, 1, 'inside a deepEqual of a list');
  assert.equal(pinnedWords(`assert.match(stderr, /${sentence.replace(/[`:]/g, '')}/);\n`).length, 1, 'as a pattern');
  assert.equal(pinnedWords(`assert.ok(stderr.includes('${sentence}'), stderr);\n`).length, 1, 'through includes');
  assert.equal(pinnedWords(`assert.equal(words, \`${sentence}\`);\n`).length, 1, 'in a template with nothing interpolated');
  assert.deepEqual(
    pinnedWords(`assert.equal(\n  stderr,\n  '${sentence}',\n);\n`),
    [`3: a whole sentence expected of what the code said — ${sentence.slice(0, 60)}`],
    'an assertion the formatter laid over four lines, found at the line the sentence is on',
  );
  assert.deepEqual(
    pinnedWords(`assert.equal(stderr, '${sentence}' + ' and nothing was written at all here');\n`).length,
    1,
    'two sentences on one line is one line to unpin',
  );

  assert.deepEqual(
    pinnedWords(
      `assert.throws(() => load(dir), refusedWith(/${sentence.replace(/[`:]/g, '')}/));\nassert.rejects(p, refusedWith('${sentence}'));\n`,
    ).length,
    2,
    'a helper expected by assert.throws or assert.rejects, whose subject is the error by construction',
  );
  assert.deepEqual(
    pinnedWords(`assert.throws(() => run('${sentence}'), { _tag: 'StepRefused' }, '${sentence}');\n`),
    [],
    'what the throws runs, and its own words, are not what it expects of the error',
  );

  assert.deepEqual(pinnedWords(`assert.equal(e._tag, 'StepRefused');\nassert.equal(code, 2);\n`), [], 'the kind and the exit code');
  assert.deepEqual(pinnedWords(`assert.match(stderr, /is a gate/);\n`), [], 'a few words the behaviour turns on');
  assert.deepEqual(pinnedWords(`assert.equal(page.heading, '${sentence}');\n`), [], 'a sentence that is not what the code said');
  assert.deepEqual(
    pinnedWords(`assert.equal(stderr, \`refused: \${why} is no step of ${sentence}\`);\n`),
    [],
    'a template that interpolates expects no fixed sentence',
  );
  assert.deepEqual(pinnedWords(`/** assert.equal(stderr, '${sentence}'); */\n`), [], 'and one quoted in a comment');
  assert.equal(
    pinnedWords(`const glob = 'src/*.ts';\nconst at = 'https://example.com/a'; assert.equal(stderr, '${sentence}');\n`).length,
    1,
    'a // in a string or a /* in a glob is no comment, and blanks nothing after it',
  );
});

/** The lines of `text` that `refusalWords` finds, by their numbers. */
const refusalLines = (text: string) => refusalWords(text).map((line) => Number.parseInt(line));

test("REFUSED: a test that matches an error's message against words is found, at any length, in each shape", () => {
  const found = (text: string, why = text) => assert.deepEqual(refusalLines(`${text}\n`), [1], why);
  found('await assert.throws(() => load(dir), /is a gate/);', 'a short pattern counts');
  found('await assert.rejects(p, new RegExp(id));');
  found("await assert.rejects(p, { message: 'gate' });");
  found('await assert.rejects(p, { message: /gate/ });');
  found('assert.throws(f, (x) => /g/.test(x.message));', 'a function reading the message, whatever its parameter is named');
  assert.deepEqual(refusalLines('assert.rejects(\n  p,\n  (e: Error) =>\n    e.message.includes(x),\n);\n'), [3], 'laid over lines');

  for (const read of [
    "err.message.includes('a')",
    "err.message.startsWith('a')",
    "err.message.endsWith('a')",
    'err.message.match(/a/)',
    'err.message.search(/a/)',
    "err.message.indexOf('a')",
    'err.message === words',
    "'a' !== err.message",
    '/a/.test(error.message)',
    'assert.equal(err.message, words)',
    'assert.match(e.message, /a/)',
    'assert.doesNotMatch(e.message, /a/)',
    "assert.deepEqual([e._tag, e.message], ['X', words])",
    "assert.ok(err.message.includes('a') && err.message.includes('b'), err.message)",
    'return err.message;',
    'refused = err.message;',
    "names(body.message, 'fact')",
    '({ tag, message: refusal.message })',
  ])
    found(read);
  found('const refusedAs = (run, ...facts) => assert.rejects(run, (e: Error) => facts.every((f) => e.message.includes(f)));');
  assert.deepEqual(
    refusalLines("await refusedAs(go(), 'a', 'b');\n"),
    [],
    'a call of the helper adds none: its body is where the words are',
  );

  for (const receiver of ['e', 'err', 'error', 'refusal', 'refused', 'body', 'res.body', 'parseError', 'hireRefusal', 'stepRefused']) {
    found(`words(${receiver}.message);`);
    found(`words(${receiver}?.message);`);
  }
  found('words((x as Error).message);', 'a cast to Error');
  found('words(((await res.json()) as InboxRefused).message);', 'a cast to a type ending Refused, nested');
  found('words((x as Status).message);', 'a cast to the api’s Status');
  assert.deepEqual(
    refusalLines('let failure: (Error & { exitCode?: unknown }) | undefined;\nfailure.message.startsWith(a);\n'),
    [2],
    'a name annotated as an error',
  );
  assert.deepEqual(refusalLines('const caught = thrown as ParseError;\ncaught.message === a;\n'), [2], 'a name cast to one');
});

test("REFUSED: what is no error's message, a code and a field are not found", () => {
  const none = (text: string, why = text) => assert.deepEqual(refusalLines(`${text}\n`), [], why);
  none('assert.equal(res.status, 422, body.message);', 'the words of an assertion that compares something else');
  none('assert.ok(done, err.message);');
  none("assert.deepEqual([e._tag, e.exitCode], ['X', 2], e.message);");
  none("assert.throws(f, { _tag: 'X' }, err.message);", 'the third argument of a throws');
  none("assert.throws(f, 'a node says its kind');", 'a string, which Node takes as the assertion’s own message');
  none('words(typeof body.message);');
  none('assert.ok(err.message.length <= BOUND);');
  none('assert.ok(err.message);', 'a presence check');
  none(
    "assert.rejects(p, (e: Error) => { assert.equal(e._tag, 'X', e.message); return true; });",
    'a validator whose message is its own words',
  );
  none("const t = 'x {err.message}';", 'a message quoted in a string');
  none('throw new Error(`x: ${err.message}`);', 'a template');
  none('/** assert.match(err.message, /x/); */', 'a comment');
  none("assert.rejects(p, { _tag: 'NotFound' });");
  none('assert.rejects(p, NotFound);');
  none("assert.rejects(p, (e) => { assert.equal(e._tag, 'X'); return true; });");
  none("assert.equal(err.reason, 'NotFound');");
  none('assert.deepEqual(body.details.causes, causes);');
  none("err.messages.includes('a');", 'messages is no message');
  none('assert.rejects(p, refusedWith(/x/));', 'a helper call: its body is what counts');
  for (const read of [
    "step.message === 'Go.'",
    's.message',
    "said.message.includes('a')",
    'steps[0].message',
    'written[0]?.message',
    "landed.message.includes('a')",
    'applied.status.message',
    'status.message',
    'transcript.message',
    'say.message',
  ])
    none(read, `a ${read.split('.')[0]} is no error`);
  assert.deepEqual(refusalLines('let said: Say;\nsaid.message.includes(a);\n'), [], 'a name annotated as a type that is no error’s');
});

test("REFUSED: one line is counted once, and a line that holds an error's message is not also a pinned sentence", () => {
  const sentence = 'the `check` of a step that is a gate is refused: a gate has no check to run';
  const plain = sentence.replace(/[`:]/g, '');
  for (const text of [
    `assert.equal(e.message, '${sentence}');`,
    `assert.throws(f, /${plain}/);`,
    `assert.rejects(p, { message: '${sentence}' });`,
    `assert.ok(error.message.includes('${sentence}'), error.message);`,
  ]) {
    assert.deepEqual(pinnedWords(`${text}\n`), [], `${text}: not a pinned sentence`);
    assert.deepEqual(refusalLines(`${text}\n`), [1], `${text}: an error's message`);
  }
  const helper = `assert.throws(f, refusedWith(/${plain}/));\n`;
  assert.equal(pinnedWords(helper).length, 1, 'a sentence of a helper is the first rule’s');
  assert.deepEqual(refusalLines(helper), [], 'and not the second’s');
});

test('REFUSED: a floor at a bound the shipped code owns is found; a ceiling, a local bound and a wait on an event are not', () => {
  const importing = "import { FEED_LOCK_WAIT_MS, HEADER_BYTES } from '../src/core/engine/feed.ts';\n";
  assert.deepEqual(pinnedWords(importing), [], 'the import pins no sentence');
  assert.deepEqual(waitedOut(`${importing}assert.ok(waited >= FEED_LOCK_WAIT_MS, \`waited \${waited} ms\`);\n`), [
    '2: a floor at a bound the shipped code owns — waited >= FEED_LOCK_WAIT_MS',
  ]);
  assert.deepEqual(
    waitedOut(`${importing}assert.ok(FEED_LOCK_WAIT_MS <= waited);\n`),
    ['2: a floor at a bound the shipped code owns — FEED_LOCK_WAIT_MS <= waited'],
    'the bound on the left is the same floor',
  );
  assert.deepEqual(
    waitedOut(`${importing}assert.ok(\n  ms >= FEED_LOCK_WAIT_MS,\n  'the bound',\n);\n`),
    ['3: a floor at a bound the shipped code owns — ms >= FEED_LOCK_WAIT_MS'],
    'laid over several lines',
  );

  assert.deepEqual(
    waitedOut(`${importing}assert.ok(ms < FEED_LOCK_WAIT_MS + 3_000, \`\${ms} ms\`);\n`),
    [],
    'a ceiling says the pass went on without waiting',
  );
  assert.deepEqual(
    waitedOut(`${importing}const SHORT_MS = 200;\nassert.ok(waited >= SHORT_MS);\n`),
    [],
    'a floor at a bound the test shortened is the rule’s own answer',
  );
  assert.deepEqual(waitedOut(`${importing}await until(t, () => box.lines.length >= 1, 'the words');\n`), [], 'a wait on an event');
  assert.deepEqual(
    waitedOut("import { until, WAITED } from '../src/waits/index.ts';\ntest('a slow one', WAITED, async () => {});\n"),
    [],
    'WAITED carries node’s per-test timeout and measures no waiting',
  );
  assert.deepEqual(
    waitedOut(`${importing}assert.ok(bytes >= HEADER_BYTES);\n`),
    [],
    'a shipped constant that is no duration is no bound anything waits for',
  );
  assert.deepEqual(waitedOut(`/** assert.ok(waited >= FEED_LOCK_WAIT_MS); */\n`), [], 'one quoted in a comment');
});

/**
 * What `held` owes against `owed`, in words saying what to do: a file the baseline does not name, a count that has grown, a count
 * that was lowered while the lines are still there, and an entry whose lines are gone. `fix` is what a file that still holds some is
 * told to do about it.
 */
export const owingOf = (held: Readonly<Record<string, number>>, owed: Readonly<Record<string, number>>, fix: string) => {
  const refused: string[] = [];
  for (const [file, count] of Object.entries(held)) {
    const due = owed[file];
    if (due === undefined) refused.push(`${file} holds ${count}, and the baseline names none: ${fix}`);
    else if (count > due) refused.push(`${file} holds ${count} where the baseline names ${due}: ${fix} — the baseline only shrinks`);
    else if (count < due) refused.push(`${file} holds ${count} where the baseline names ${due}: lower the count to ${count}`);
  }
  for (const file of Object.keys(owed)) {
    if (held[file] === undefined) refused.push(`${file} holds none any more: take its line out of the baseline, which only shrinks`);
  }
  return refused;
};

test('REFUSED: the baseline cannot grow, cannot be lowered while the lines are there, and keeps no stale entry', () => {
  const fix = 'unpin it';
  assert.deepEqual(owingOf({ 'a.test.ts': 2 }, { 'a.test.ts': 2 }, fix), [], 'what the baseline names, exactly, is owed and no more');
  assert.deepEqual(owingOf({ 'a.test.ts': 2, 'b.test.ts': 1 }, { 'a.test.ts': 2 }, fix), [
    'b.test.ts holds 1, and the baseline names none: unpin it',
  ]);
  assert.deepEqual(
    owingOf({ 'a.test.ts': 3 }, { 'a.test.ts': 2 }, fix),
    ['a.test.ts holds 3 where the baseline names 2: unpin it — the baseline only shrinks'],
    'a count grown — a new assertion, or a number lowered while the lines are still there — is the same refusal',
  );
  assert.deepEqual(
    owingOf({ 'a.test.ts': 1 }, { 'a.test.ts': 2 }, fix),
    ['a.test.ts holds 1 where the baseline names 2: lower the count to 1'],
    'and a baseline that names more than are there is refused too, so a cut is recorded as the diff of both files',
  );
  assert.deepEqual(owingOf({}, { 'a.test.ts': 1 }, fix), [
    'a.test.ts holds none any more: take its line out of the baseline, which only shrinks',
  ]);
});

/** A test file's source, by its path from the root. */
const readFile = (file: string) => fs.readFileSync(path.join(REPO, file), 'utf8');

/** What each of `files` holds under `rule`, each read by `read`, by its path from the root, the files that hold none left out. */
const sweep = (files: readonly string[], rule: (text: string) => string[], read = readFile) => {
  const held: Record<string, number> = {};
  for (const file of files) {
    const lines = rule(read(file));
    if (lines.length) held[file] = lines.length;
  }
  return held;
};

test('no test of the repository pins a sentence of what the code said but those the baseline names, with the count it names', () => {
  const files = testFiles();
  assert.ok(files.length > 200, 'the sweep reads the repository’s test files');
  const held = sweep(files, pinnedWords);
  assert.ok(Object.keys(held).length > 0, 'and reads their sources: the debt is not empty yet');
  assert.deepEqual(
    owingOf(
      held,
      PINNED_WORDS,
      'assert the fact, its kind and the exit code, never the sentence (`packages/templates/sdlc/skills/implement-a-change/SKILL.md`, step 2)',
    ),
    [],
  );
});

/**
 * Each of `files` that floors a measured duration at a bound the shipped code owns, read by `read`, with the fix: no baseline names one,
 * so every floor is refused.
 */
const floorsIn = (files: readonly string[], read = readFile) =>
  Object.entries(sweep(files, waitedOut, read)).map(
    ([file, count]) =>
      `${file} floors ${count} measured durations at a bound the shipped code owns: shorten the bound at the seam the code gives for it and measure the floor there (\`packages/templates/sdlc/skills/implement-a-change/SKILL.md\`, step 2)`,
  );

test('REFUSED: a test file of the sweep that floors a duration at a shipped bound is found, with no baseline to let it through', () => {
  const planted = 'packages/agent-runtime/test/planted-floor.test.ts';
  const text = "import { FEED_LOCK_WAIT_MS } from '../src/core/engine/feed.ts';\nassert.ok(waited >= FEED_LOCK_WAIT_MS);\n";
  const files = [...testFiles(), planted];
  assert.deepEqual(
    floorsIn(files, (file) => (file === planted ? text : readFile(file))).map((refusal) => refusal.split(' ')[0]),
    [planted],
  );
});

test('no test of the repository floors a measured duration at a bound the shipped code owns', () => {
  const files = testFiles();
  assert.ok(files.length > 200, 'the sweep reads the repository’s test files');
  assert.deepEqual(floorsIn(files), []);
});

/**
 * Each of `files` that matches an error's message against words, read by `read`, against `REFUSAL_WORDS`, with the fix.
 * @param files test files, by their paths from the root
 * @param read how each file's source is read
 */
const refusalsIn = (files: readonly string[], read = readFile) =>
  owingOf(
    sweep(files, refusalWords, read),
    REFUSAL_WORDS,
    'assert the reason, its causes and its details (`packages/objects/CLAUDE.md`, *Every refusal is a Status*), never the message',
  );

test("REFUSED: a test file of the orchestrator that matches an error's message is found", () => {
  const text = 'await assert.rejects(run(), /is a gate/);\n';
  const planted = 'packages/agent-orchestrator/test/planted-words.test.ts';
  const read = (file: string) => (file === planted ? text : readFile(file));
  assert.deepEqual(
    refusalsIn([...testFiles(), planted], read).map((refusal) => refusal.split(' ')[0]),
    [planted],
  );
});

test("REFUSED: a helper under a test/ folder that matches an error's message is found, and a module of the source is not read", () => {
  const text = 'export const said = (err: Error, fact: string) => err.message.includes(fact);\n';
  const helpers = ['packages/objects/test/planted.ts', 'apps/api/test/fixtures/planted.ts', 'tools/guards/test/planted.ts'];
  const planted = [...helpers, 'packages/objects/src/planted.ts', 'packages/objects/src/latest/planted.ts'];
  const read = (file: string) => (planted.includes(file) ? text : readFile(file));
  assert.deepEqual(
    refusalsIn([...testFiles(), ...planted.filter(isTestSource)], read).map((refusal) => refusal.split(' ')[0]),
    helpers,
  );
  assert.ok(testFiles().includes('packages/agent-orchestrator/test/forgetting.ts'), 'the sweep reads the helpers git lists');
});

test("no test of the repository matches an error's message against words but those the baseline names, with the count it names", () => {
  const files = testFiles();
  assert.ok(files.length > 200, 'the sweep reads the repository’s test files');
  assert.deepEqual(refusalsIn(files), []);
});

test('no test of the api shares a stand-in across its tests: each makes its own with `eachTest` (`apps/api/test/placed.ts`)', () => {
  const files = testFiles().filter((f) => f.startsWith('apps/api/'));
  assert.ok(files.length > 50, 'the sweep reads the api’s test files');
  assert.deepEqual(sweep(files, sharedStandIns), {});
});

test('every file the baseline names is a test file or a test helper of the repository', () => {
  const files = testFiles();
  for (const file of [...Object.keys(PINNED_WORDS), ...Object.keys(REFUSAL_WORDS)]) {
    assert.ok(files.includes(file), `${file} is no test file or helper of the repository: take its line out of the baseline`);
  }
});
