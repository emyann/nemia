/**
 * The board's words are few (`DESIGN.md`, *How text is written*): each text of `src` is held to its place's length by
 * `lengthVerdict` (`text.ts`, proved by `contracts/text-length.contract.ts`) and to the `longText` list of the baseline
 * (`test/baseline/longText/`), which only shrinks. A text that is meant to stay long is in `KEPT`, with why. An entry is
 * `<path from the workspace root>#<the text, its whitespace collapsed, each substitution {}>`, once a file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from 'test-kit/repo';
import { scratch } from 'test-kit/scratch';
import { heldTo } from './held.ts';
import { longTextIn, measureOf, textsOf } from './text.ts';

/** The board's folder, from the workspace root. */
const BOARD = 'apps/web/';

/** Why a form's long name stays: the look's `Form` writes its `label` as an `aria-label`, which no page draws. */
const FORM_NAME = "a form's name for a screen reader, drawn nowhere";

/** Why a field's long name stays: nothing draws the label of a `FormField` under `hideLabel`, which is its `aria-label`. */
const FIELD_NAME = "a field's name for a screen reader, its label hidden";

/**
 * The long texts that stay, each by its entry (`<path>#<text>`) and why it is no debt: a concept of Nemia's own told once in a
 * short sentence, a line that warns or says a format, an error's next step. Empty until an area keeps one.
 */
const KEPT: Readonly<Record<string, string>> = {
  'apps/web/src/components/factory/RulesTab.tsx#The whole rules file': FORM_NAME,
  'apps/web/src/components/run/StartRun.tsx#Start a run of {}': FORM_NAME,
  'apps/web/src/components/gate/QuestionsForm.tsx#A note to {} beside the answers': FIELD_NAME,
  'apps/web/src/components/gate/Raise.tsx#A note to {} beside the answers': FIELD_NAME,
  'apps/web/src/components/step/CustomInstructions.tsx#Custom instructions for {}': FORM_NAME,
  'apps/web/src/components/library/AddOnSheet.tsx#Adding or removing it files a change you approve. Runs already started keep what they have.':
    "the sheet's one warning, in the owner's own words: what pressing files, and that started runs keep what they have",
  'apps/web/src/components/factory/template/UpgradePreview.tsx#A person approves this: it runs code from a catalog nobody vouched for, or gives a role that sets Secrets.':
    'the one warning of a plan only a person files, from a catalog nobody vouched for or with a role that sets Secrets: it says why',
  'apps/web/src/components/view/ViewedFile.tsx#This file is lost: its bytes are no longer in the store.':
    "a concept of Nemia's own: lost is not removed, and a new user is told what it means where the file would be",
  'apps/web/src/lib/words.ts#Nobody has looked at it. What it runs is filed by you alone.':
    "the warning of an unreviewed catalog, in the owner's own words: nobody vouched for it, and only a person files what it runs",
  'apps/web/src/lib/inUse.ts#Close to its limit. Past it, a program it runs is killed.':
    'the one warning a session near its memory limit gives: what happens past it, which no word of the figure says',
  'apps/web/src/components/factory/DeleteFactory.tsx#Its runs go, with their logs and transcripts, then its settings and secrets. Branches stay.':
    'the warning of a delete nothing takes back: what goes with the factory, and the one thing that does not',
  'apps/web/src/components/factory/SetRetention.tsx#They go at the next sweep, or when their notice ends.':
    'the warning of a removal nothing takes back, in the approved words: when what is counted goes, at once or after its notice',
  'apps/web/src/components/run/FilesFate.tsx#They stay, listed in default. Whoever may read files there may read these.':
    'the approval asked it before the press: where the files kept will be listed, and who may then read them',
  'apps/web/src/components/storage/StorageScan.tsx#Sizes what Nemia’s work fills outside the store: factories’ volumes and the command line’s cache.':
    "a concept of Nemia's own, told once, before the first scan: what a scan reads, so a person knows what they start",
};

/**
 * What is wrong with `kept` against what the tree holds.
 * @param kept The kept texts, each with why.
 * @param found Every long text of the tree.
 */
const keptCheck = (kept: Readonly<Record<string, string>>, found: readonly string[]) => [
  ...Object.keys(kept)
    .filter((entry) => !found.includes(entry))
    .map((entry) => `stale: ${entry}`),
  ...Object.entries(kept)
    .filter(([, why]) => why.trim() === '')
    .map(([entry]) => `no why: ${entry}`),
];

/** A scratch board holding `files` under its `src`. */
const planted = (files: Record<string, string>) => {
  const root = scratch('few-words-');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
};

test('REFUSED: a long text in JSX, a title, a word table and a template is found; a class, a path, a key, aria, a log, a story and the kit are not', () => {
  const root = planted({
    'src/a.tsx': [
      "import { Thing } from './some/long/path/for/the/thing';",
      "type Mode = 'a long literal type that is not text at all';",
      'export const A = ({ n }: { n: number }) => (',
      '  <section title="This title says far more than it needs to say here" aria-label="A long label for a screen reader to read out" className="flex items-center gap-2 px-4 to-the-end">',
      '    <Body>The factory has no run yet, so there is nothing to show you here.</Body>',
      '    <p>{`${n} runs are waiting on you and every one of them needs a decision before the end`}</p>',
      '  </section>',
      ');',
      "export const WORDS = { empty: 'There is nothing in this list for you to read yet, come back later' };",
      "console.log('This is a sentence for the log that is much too long to count');",
      "const WHERE = 'runs/of/the/day for you and all of the rest of it too';",
      'const Q = <Body>Claude Code&apos;s own prompt is the one the run is told by its agent</Body>;',
    ].join('\n'),
    'src/a.fixture.ts': "export const F = 'The factory has no run yet, so there is nothing to show you here.';\n",
    'src/a.stories.tsx': 'export const S = () => <Body>The factory has no run yet, so there is nothing to show you here.</Body>;\n',
    'src/components/ui/k.tsx': 'export const K = () => <Body>The factory has no run yet, so there is nothing to show you here.</Body>;\n',
  });
  assert.deepEqual(longTextIn(root), [
    "apps/web/src/a.tsx#Claude Code's own prompt is the one the run is told by its agent",
    'apps/web/src/a.tsx#The factory has no run yet, so there is nothing to show you here.',
    'apps/web/src/a.tsx#There is nothing in this list for you to read yet, come back later',
    'apps/web/src/a.tsx#This title says far more than it needs to say here',
    'apps/web/src/a.tsx#{} runs are waiting on you and every one of them needs a decision before the end',
  ]);
});

test('REFUSED: a label is a button, a tab, a heading or a label prop, and a text under another part is a line', () => {
  const places = (source: string) => textsOf('x.tsx', source).map(({ place, text }) => `${place}:${text}`);
  assert.deepEqual(places('const a = <Button>Skip, go to the board</Button>;'), ['label:Skip, go to the board']);
  assert.deepEqual(places('const a = <Tab label="Raise the budget and go round again" />;'), ['label:Raise the budget and go round again']);
  assert.deepEqual(places('const a = <Body>Raise the budget and go round again</Body>;'), ['line:Raise the budget and go round again']);
  assert.deepEqual(places('const a = <p>Waiting for <code>the run</code> to end first</p>;'), [
    'line:Waiting for',
    'line:the run',
    'line:to end first',
  ]);
});

test('REFUSED: a label over three words is long and a line of the same words is not; a short label and two short sentences are not', () => {
  const root = planted({
    'src/b.tsx': [
      'export const B = () => (',
      '  <>',
      '    <Button>Skip, go to the board</Button>',
      '    <Tab label="Raise the budget and go round again" />',
      '    <Button>Add a skill</Button>',
      '    <Body>Skip, go to the board</Body>',
      '    <Body>No folders. Runs need one.</Body>',
      '  </>',
      ');',
    ].join('\n'),
  });
  assert.deepEqual(longTextIn(root), [
    'apps/web/src/b.tsx#Raise the budget and go round again',
    'apps/web/src/b.tsx#Skip, go to the board',
  ]);
});

test('REFUSED: the count of words and sentences', () => {
  assert.deepEqual(measureOf('line', 'No folders. Runs need one.'), { place: 'line', words: 5, sentences: 2 });
  assert.equal(measureOf('line', '{} runs wait on you').words, 5);
  assert.equal(measureOf('line', 'v1.2 is out').sentences, 1);
  assert.equal(measureOf('line', 'Two words - no dash').words, 4);
});

test('REFUSED: a kept text the tree no longer holds, or one kept with no why', () => {
  assert.deepEqual(keptCheck({ 'apps/web/src/a.tsx#One': 'a concept' }, ['apps/web/src/a.tsx#One']), []);
  assert.deepEqual(keptCheck({ 'apps/web/src/a.tsx#One': 'a concept' }, []), ['stale: apps/web/src/a.tsx#One']);
  assert.deepEqual(keptCheck({ 'apps/web/src/a.tsx#One': ' ' }, ['apps/web/src/a.tsx#One']), ['no why: apps/web/src/a.tsx#One']);
});

test("the board's src holds its long text to the longText list, which only shrinks", () => {
  const found = longTextIn(path.join(REPO, BOARD));
  assert.deepEqual(keptCheck(KEPT, found), []);
  heldTo(
    found.filter((entry) => !(entry in KEPT)),
    'longText',
    "say it in a word or two, or delete it where it only restates its word; a concept of Nemia's own, a warning or a format stays in KEPT with why",
  );
});
