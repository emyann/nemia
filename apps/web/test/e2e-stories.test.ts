/**
 * What a change did to the board's look (`e2e/stories/changed.ts`) with no browser, on a planted git tree: a story importing a part
 * importing a lib file, and the approved pictures of its stories. What a change touches is read along the first parent, so what a merged
 * branch changed is not the work's; it prints Storybook's ids of the stories it reaches and the approved pictures it added,
 * changed and removed, and launches nothing; a changed part no story reaches is refused, exit 1, named; what every story is drawn in
 * (the preview, what it imports, the stylesheets those import) reaches every story. A person's targets (`--targets`) are read off their
 * folder's names and paired with their stories' approved pictures, a target naming no story, or the light theme, refused; `--out`
 * takes their matches and no copy of an approved picture. Each case a row. And what `npm run stories` refuses before it starts
 * anything (`e2e/stories/pinned.ts`): the facts it reads for `storiesRunOf`, whose laws hold which run is refused.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { approvedName } from './e2e/stories/changed.ts';
import { runStories } from './e2e/stories/pinned.ts';
import { matchesOf, targetsOf, type Match } from './e2e/stories/targets.ts';

const CHANGED = path.join(import.meta.dirname, 'e2e', 'stories', 'changed.ts');
const PINNED = path.join(import.meta.dirname, 'e2e', 'stories', 'pinned.ts');

/** Writes `files` under `root`, each by its path from it. */
const write = (root: string, files: Record<string, string>) => {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
};

/** Runs git in `root`, as a fixed author, its output trimmed. */
const git = (root: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd: root,
    encoding: 'utf8',
  }).trim();

/** Commits every file under `root` with `message`, and its id. */
const commit = (root: string, message: string) => {
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', message);
  return git(root, 'rev-parse', 'HEAD');
};

const MONEY = 'apps/web/src/lib/money.ts';
const CARD = 'apps/web/src/components/run/Card.tsx';
const BARE = 'apps/web/src/components/run/Bare.tsx';
const COMPOSER = 'apps/web/src/components/run/Composer.tsx';
const LONE = 'apps/web/src/components/look/Lone.tsx';
const TAG_STORIES = 'apps/web/src/components/look/Tag.stories.tsx';
const PREVIEW = 'apps/web/.storybook/preview.tsx';
const STYLES = 'apps/web/src/styles.css';
const THEME = 'packages/ui/theme/theme.css';
const MEANINGS = 'packages/ui/styles/meanings.css';
const KIT_THEME = 'packages/ui/src/ds/tokens/theme.css';
const KIT_CARD = 'packages/ui/src/ds/components/Card.tsx';
const GRAIN = 'apps/web/src/components/look/grain.css';
const DRAWN = 'apps/web/.storybook/drawn.ts';
const WIDE = 'apps/web/test/approved/run-card--wide.png';
const NARROW = 'apps/web/test/approved/run-card--narrow-one.png';
const PLAIN = 'apps/web/test/approved/look-tag--plain.png';

/**
 * A repository with a part, its story, a lib file it imports, a story of the look reaching nothing, two parts with no story, a feature
 * with none that only composes, and the approved pictures of two stories.
 */
function planted() {
  const root = scratch('stories-shoot-');
  git(root, 'init', '-q', '-b', 'main');
  write(root, {
    [MONEY]: 'export const dollars = (n: number) => String(n);\n',
    [CARD]:
      "import { Card as Frame } from 'ui/ds';\nimport { dollars } from '@/lib/money';\nexport function Card() { return <Frame>{dollars(1)}</Frame>; }\n",
    'apps/web/src/components/run/Card.stories.tsx':
      "import type { Meta, StoryObj } from '@storybook/react-vite';\nimport { Card } from './Card';\n" +
      "const meta: Meta = { title: 'Run/Card' };\nexport default meta;\n" +
      'export const Wide: StoryObj = { render: () => <Card /> };\nexport const NarrowOne: StoryObj = { render: () => <Card /> };\n',
    [TAG_STORIES]: "export default { title: 'Look/Tag' };\nexport const Plain = {};\n",
    [BARE]: "import { useState } from 'react';\nexport function Bare() { const [n] = useState(0); return <p>{n}</p>; }\n",
    [COMPOSER]: "import { Card } from './Card';\nexport function Composer() { return <Card />; }\n",
    [LONE]: 'export function Lone() { return null; }\n',
    [PREVIEW]:
      "import { x } from 'react';\nimport '../src/styles.css';\nimport { undrawn } from './drawn';\n" +
      "import { Lone } from '../src/components/look';\nexport default {};\n",
    'apps/web/src/components/look/index.ts': "export { Lone } from './Lone';\n",
    [DRAWN]: 'export const undrawn = () => false;\n',
    [STYLES]: "@import 'tailwindcss';\n@import 'ui/styles.css';\n" + "@import './components/look/grain.css';\n",
    'packages/ui/package.json': JSON.stringify({
      exports: { './ds': './src/ds/index.ts', './ds/components/*': './src/ds/components/*.tsx', './styles.css': './styles/styles.css' },
    }),
    'packages/ui/styles/styles.css':
      "@import '../theme/theme.css';\n@import './meanings.css';\n/* @import '../src/ds/tokens/theme.css'; */\n",
    [MEANINGS]: ':root { --meaning-yours: #676000; }\n',
    'packages/ui/src/ds/index.ts': "export { default as Card } from './components/Card';\n",
    [KIT_CARD]: 'export default function Card() { return null; }\n',
    [THEME]: ':root { --md-sys-color-secondary: #5fa8b8; }\n',
    [GRAIN]: '.grain { opacity: 0.1; }\n',
    [KIT_THEME]: ':root {}\n',
    [WIDE]: 'wide',
    [PLAIN]: 'plain',
  });
  return { root, base: commit(root, 'base') };
}

/** What `changed.ts` prints. */
type Listed = { stories: string[]; bare: string[]; added: string[]; changed: string[]; removed: string[] };

/** `changed.ts` with `args`, from the planted board, with no browser it could launch: its exit and what it printed. */
const listed = (root: string, ...args: string[]) => {
  const ran = spawnSync(process.execPath, [CHANGED, ...args], {
    cwd: path.join(root, 'apps', 'web'),
    encoding: 'utf8',
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path.join(root, 'no-browsers') },
  });
  const said = ran.stdout.trim();
  return { status: ran.status, said: said === '' ? undefined : (JSON.parse(said) as Listed) };
};

const CARD_STORIES = ['run-card--wide', 'run-card--narrow-one'];

test("what a change touches of the stories, along the work's first parent, by Storybook's ids", () => {
  const { root, base } = planted();
  git(root, 'checkout', '-q', '-b', 'work');
  write(root, { [MONEY]: 'export const dollars = (n: number) => n.toFixed(2);\n' });
  commit(root, 'a lib file a part reads');
  assert.deepEqual(
    listed(root, '--base', base),
    { status: 0, said: { stories: CARD_STORIES, bare: [], added: [], changed: [], removed: [] } },
    'the story of the part reading it',
  );

  git(root, 'checkout', '-q', 'main');
  write(root, { [TAG_STORIES]: "export default { title: 'Look/Tag' };\nexport const Plain = { args: {} };\n" });
  commit(root, "main's own change");
  git(root, 'checkout', '-q', 'work');
  git(root, 'merge', '-q', '--no-ff', '--no-edit', 'main');
  assert.deepEqual(listed(root, '--base', base).said?.stories, CARD_STORIES, "main's change, merged, is not the work's");
});

test('REFUSED: a changed part no story reaches, named, exit 1; a deleted part owes none', () => {
  const { root } = planted();
  assert.deepEqual(listed(root, '--changed', BARE, CARD).status, 1);
  assert.deepEqual(listed(root, '--changed', BARE, CARD).said?.bare, [BARE]);
  fs.unlinkSync(path.join(root, BARE));
  assert.deepEqual(listed(root, '--changed', BARE), {
    status: 0,
    said: { stories: [], bare: [], added: [], changed: [], removed: [] },
  });
});

test('a changed feature that only composes parts and that no story reaches is not bare; a part of the look that does is', () => {
  const { root } = planted();
  assert.deepEqual(listed(root, '--changed', COMPOSER).said?.bare, []);
  assert.deepEqual(listed(root, '--changed', COMPOSER, LONE).said?.bare, [LONE]);
});

test('the touched stories in the order of their files, every story of a file in its order', () => {
  const { root } = planted();
  assert.deepEqual(
    listed(root, '--changed', MONEY, TAG_STORIES).said?.stories,
    ['look-tag--plain', ...CARD_STORIES],
    'look/ before run/, whatever order the paths came in',
  );
});

test('REFUSED: the bare parts in the order their files were handed in, whichever comes first', () => {
  const { root } = planted();
  assert.deepEqual(listed(root, '--changed', BARE, LONE).said?.bare, [BARE, LONE], 'run/ handed first, named first');
  assert.deepEqual(listed(root, '--changed', LONE, BARE).said?.bare, [LONE, BARE], 'look/ handed first, named first');
});

const EVERY_STORY = ['look-tag--plain', ...CARD_STORIES];

test('a change to a stylesheet the board styles import touches every story; a stylesheet named only in a comment none', () => {
  const { root } = planted();
  assert.deepEqual(listed(root, '--changed', THEME).said?.stories, EVERY_STORY, 'the theme');
  assert.deepEqual(listed(root, '--changed', MEANINGS).said?.stories, EVERY_STORY, 'the meanings beside it');
  assert.deepEqual(listed(root, '--changed', STYLES).said?.stories, EVERY_STORY, 'the stylesheet the preview imports');
  assert.deepEqual(listed(root, '--changed', GRAIN).said?.stories, EVERY_STORY, 'a stylesheet of the look it imports');
  assert.deepEqual(listed(root, '--changed', KIT_THEME).said?.stories, [], 'imported nowhere but in a comment');
});

test("a change to Storybook's preview, or to a file of the board it imports, touches every story", () => {
  const { root } = planted();
  assert.deepEqual(listed(root, '--changed', PREVIEW).said?.stories, EVERY_STORY, 'the preview');
  assert.deepEqual(listed(root, '--changed', DRAWN).said?.stories, EVERY_STORY, 'a file the preview imports');
});

test("a change to one part touches only the stories that reach it, though the preview imports the parts' door", () => {
  const { root } = planted();
  assert.deepEqual(listed(root, '--changed', CARD).said?.stories, CARD_STORIES, 'a part a story imports');
  assert.deepEqual(listed(root, '--changed', KIT_CARD).said?.stories, CARD_STORIES, "a component of the kit, behind the kit's door");
  const lone = listed(root, '--changed', LONE);
  assert.deepEqual([lone.status, lone.said?.stories, lone.said?.bare], [1, [], [LONE]], 'a part behind the door');
});

/** `changed.ts --targets` over a folder holding `names`, beside the planted board, with `args`: its exit, matches and stderr. */
const targeted = (root: string, names: readonly string[], ...args: string[]) => {
  const dir = path.join(root, 'targets');
  fs.mkdirSync(dir, { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(dir, name), 'png');
  const ran = spawnSync(process.execPath, [CHANGED, '--targets', dir, ...args], {
    cwd: path.join(root, 'apps', 'web'),
    encoding: 'utf8',
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path.join(root, 'no-browsers') },
  });
  const said = ran.stdout.trim();
  return {
    status: ran.status,
    said: said === '' ? undefined : (JSON.parse(said) as { stories: string[]; matches: Match[] }),
    stderr: ran.stderr,
  };
};

/** Each match's story and target, in order. */
const pairsOf = (matches: readonly Match[] | undefined) => (matches ?? []).map((m) => `${m.id} ${m.target}`);

test("a target is set beside its story's approved picture, one naming the dark theme winning over one naming none", () => {
  const { matches, unknown, light } = matchesOf(
    targetsOf([
      'target-run-card--wide.png',
      'target-run-card--narrow-one-dark.png',
      'target-look-tag--plain.png',
      'target-look-tag--plain-dark.png',
    ]),
    [...CARD_STORIES, 'look-tag--plain'],
  );
  assert.deepEqual([unknown, light], [[], []]);
  assert.deepEqual(pairsOf(matches), [
    'look-tag--plain target-look-tag--plain-dark.png',
    'run-card--narrow-one target-run-card--narrow-one-dark.png',
    'run-card--wide target-run-card--wide.png',
  ]);
  assert.deepEqual(
    matches.map((m) => [m.story, m.match]),
    [
      ['test/approved/look-tag--plain.png', 'match-look-tag--plain.png'],
      ['test/approved/run-card--narrow-one.png', 'match-run-card--narrow-one.png'],
      ['test/approved/run-card--wide.png', 'match-run-card--wide.png'],
    ],
    'the approved picture it is set beside, and the match it writes',
  );
});

test('a file not named target-*.png is ignored', () => {
  assert.deepEqual(targetsOf(['notes.md', 'run-card--wide.png', 'target-run-card--wide.jpg', 'before-run-card--wide-light.png']), []);
});

test('a target for a story the change does not touch is still matched', () => {
  const { root } = planted();
  const ran = targeted(root, ['target-look-tag--plain-dark.png', 'README.md'], '--changed', MONEY);
  assert.equal(ran.status, 0);
  assert.deepEqual(ran.said?.stories, CARD_STORIES, 'the touched stories are the change’s alone');
  assert.deepEqual(pairsOf(ran.said?.matches), ['look-tag--plain target-look-tag--plain-dark.png']);
});

test('REFUSED: a target of the light theme, in which no story is pictured, exit 1, naming its file', () => {
  const { root } = planted();
  const ran = targeted(root, ['target-run-card--wide-light.png', 'target-run-card--wide.png'], '--changed', MONEY);
  assert.equal(ran.status, 1);
  assert.equal(ran.said, undefined, 'nothing listed');
  assert.ok(ran.stderr.includes('target-run-card--wide-light.png'), 'the file named');
});

test('REFUSED: a target naming no story id, exit 1, naming its file and the nearest id', () => {
  const { root } = planted();
  const ran = targeted(root, ['target-run-card--wid.png'], '--changed', MONEY);
  assert.equal(ran.status, 1);
  assert.equal(ran.said, undefined, 'nothing listed');
  assert.ok(ran.stderr.includes('target-run-card--wid.png'), 'the file named');
  assert.ok(ran.stderr.includes('run-card--wide'), 'the nearest id named');
});

test('--out holds the matches of the targets alone: an earlier pass’s are cleared, every other file and folder is left', () => {
  const { root, base } = planted();
  write(root, { [WIDE]: 'wider' });
  commit(root, 'a picture moved');
  const out = path.join(root, 'files');
  const others = ['notes.md', 'target-run-card--wide.png', 'e2e/match-run-card--wide.png'];
  write(out, Object.fromEntries(['match-run-card--wide.png', ...others].map((file) => [file, 'earlier'])));
  fs.mkdirSync(path.join(out, 'match-folder.png'));
  assert.equal(targeted(root, [], '--base', base, '--out', out).status, 0);
  const left = fs.readdirSync(out, { recursive: true, encoding: 'utf8' }).sort();
  assert.deepEqual(left, ['e2e', 'match-folder.png', ...others].sort(), 'no copy of the picture that moved');
});

test('REFUSED: --out with no --targets, exit 1, writing nothing', () => {
  const { root, base } = planted();
  const out = path.join(root, 'files');
  assert.deepEqual(listed(root, '--base', base, '--out', out), { status: 1, said: undefined });
  assert.equal(fs.existsSync(out), false);
});

test('the approved pictures the work added, changed and removed, by name, along its first parent', () => {
  const { root, base } = planted();
  git(root, 'checkout', '-q', '-b', 'work');
  write(root, { [WIDE]: 'wider', [NARROW]: 'narrow' });
  fs.unlinkSync(path.join(root, PLAIN));
  commit(root, 'the pictures a change approves');
  const ran = listed(root, '--base', base);
  assert.equal(ran.status, 0);
  assert.deepEqual(
    [ran.said?.added, ran.said?.changed, ran.said?.removed],
    [['run-card--narrow-one'], ['run-card--wide'], ['look-tag--plain']],
  );
  git(root, 'checkout', '-q', 'main');
  write(root, { [WIDE]: "main's own" });
  commit(root, "main's own picture");
  git(root, 'checkout', '-q', 'work');
  git(root, 'merge', '-q', '--no-ff', '--no-edit', '-X', 'ours', 'main');
  assert.deepEqual(listed(root, '--base', 'main').said?.changed, ['run-card--wide'], "main's, merged, is not the work's");
});

test('an approved picture is named by its story, and nothing else under the folder is one', () => {
  assert.equal(approvedName('apps/web/test/approved/run-card--wide.png'), 'run-card--wide');
  assert.equal(approvedName('apps/web/test/approved/notes.md'), undefined);
  assert.equal(approvedName('apps/web/test/approved/light/run-card--wide.png'), undefined);
  assert.equal(approvedName('apps/web/src/run-card--wide.png'), undefined);
});

test("a picture changed in one commit and put back to the base's bytes in the next is none of the change's", () => {
  const { root, base } = planted();
  write(root, { [WIDE]: 'wider' });
  commit(root, 'a picture moved');
  write(root, { [WIDE]: 'wide' });
  commit(root, 'and put back');
  const { said } = listed(root, '--base', base);
  assert.deepEqual([said?.added, said?.changed, said?.removed], [[], [], []]);
});

/** A story file of the board, which a redraw could name. */
const A_STORY = 'src/components/look/Plate.stories.tsx';

/** `pinned.ts --update` over a real story file with `env`, and no `npx` it could start a Vitest by: its exit and what it printed. */
const redrawn = (env: Readonly<Record<string, string>>) => {
  const ran = spawnSync(process.execPath, [PINNED, '--update', A_STORY], {
    encoding: 'utf8',
    env: { ...process.env, PATH: scratch('no-npx-'), ...env },
  });
  return { status: ran.status, started: ran.stdout };
};

test('REFUSED: --update under CI, and --update off the pinned place, exit 2, before any story runs', () => {
  assert.deepEqual(redrawn({ CI: '1' }), { status: 2, started: '' }, 'under CI');
  assert.deepEqual(
    redrawn({ CI: '', PLAYWRIGHT_BROWSERS_PATH: scratch('no-browsers-') }),
    { status: 2, started: '' },
    'no pinned Chromium',
  );
});

test('REFUSED in the pinned place: --update of no story file, or naming none; and a flag there is not', () => {
  const web = scratch('stories-board-');
  write(web, { 'src/A.stories.tsx': '', 'src/A.tsx': '' });
  const asked = (...argv: string[]) => runStories(web, argv, { why: undefined, ci: false });
  for (const [argv, why] of [
    [['--update', 'A.stories.tsx'], 'a name Vitest would match loosely'],
    [['--update', 'src/A.tsx'], 'a file that is no story'],
    [['--update'], 'no file named'],
    [['-u', 'src/A.stories.tsx'], 'a flag there is not'],
  ] as const)
    assert.equal(asked(...argv), 2, why);
});
