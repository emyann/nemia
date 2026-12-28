/**
 * The approved pictures redrawn in place (`npm run stories -- --update <file>…`, `runStories` of `stories/pinned.ts`) on a scratch board
 * of its own, never the checkout's: its Vitest project `storybook` takes the board's own comparison (`.storybook/compare.ts`,
 * `pictureMatcher`) over story files that are plain tests drawing a ground. A missing picture is added, a light canary's too; one that
 * differs is written over; one that matches keeps its bytes, though a new drawing of it would be encoded otherwise; a story file not
 * named keeps its picture; and a run asked to draw nothing fails on a difference and writes none. The scratch board's files share one
 * page, as the board's do (`isolate: false`), so three files in one run prove that every file of a batch is compared and redrawn, and
 * that a run whose later files are not compared fails (`everyCompared.ts`). `npm run e2e -- --look` runs this, and a whole `npm run e2e`
 * first; it launches Chromium, through Vitest.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { scratch } from 'test-kit/scratch';
import { LIGHT_CANARIES } from '../../.storybook/approved.ts';
import { WAITED } from '../waits.ts';
import { runStories } from './stories/pinned.ts';
import { REPO, WEB } from './world.ts';

/** The pinned place, outside CI, wherever this test runs: the scratch board's pictures are drawn and compared on one machine. */
const HERE = { why: undefined, ci: false };

const CANARY = LIGHT_CANARIES[0] ?? '';
const NAMED = 'src/Named.stories.tsx';
const OTHER = 'src/Other.stories.tsx';
const MOVES = 'test/approved/scratch--moves.png';
const STAYS = 'test/approved/scratch--stays.png';
const LIT = `test/approved/${CANARY}.png`;
const LIT_LIGHT = `test/approved/light/${CANARY}.png`;
const UNNAMED = 'test/approved/other--moves.png';

/** The scratch board's Vitest config: the board's comparison, in a browser as the stories project has it. */
const CONFIG = `import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { pictureMatcher } from '${WEB}/.storybook/pictures.ts';
import { everyCompared } from '${WEB}/.storybook/everyCompared.ts';
import { scheme } from '${WEB}/.storybook/schemeBuild.ts';

export default defineConfig({
  server: { fs: { allow: ['.', '${REPO}'] } },
  test: {
    projects: [
      {
        extends: true,
        plugins: [everyCompared()],
        test: {
          name: 'storybook',
          maxWorkers: 1,
          isolate: false,
          include: ['src/*.stories.tsx'],
          setupFiles: ['${WEB}/.storybook/compare.ts'],
          provide: { approvedCompare: process.env.STORIES_PINNED === '1' },
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({ contextOptions: { colorScheme: 'dark', reducedMotion: 'reduce' } }),
            instances: [{ browser: 'chromium' }],
            commands: { scheme, resetMousePosition: async ({ page }) => page.mouse.move(0, 0) },
            expect: { toMatchScreenshot: pictureMatcher },
          },
        },
      },
    ],
  },
});
`;

/** A story file whose stories each draw a ground of one colour, by their ids, after the lines `first` it opens with. */
const storyFile = (stories: Readonly<Record<string, string>>, first = '') =>
  `import { test, vi } from 'vitest';
${first}
for (const [id, colour] of Object.entries(${JSON.stringify(stories)}))
  test(id, ({ task }) => {
    task.meta.storyId = id;
    document.body.innerHTML = '<div data-story-ground><p style="margin:0;width:40px;height:40px;background:' + colour + '"></p></div>';
  });
`;

/** The PNG `png` with the same pixels in other bytes: its data stored without compression, in one chunk. */
const encodedAgain = (png: Buffer) => {
  const before: Buffer[] = [png.subarray(0, 8)];
  const data: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const end = at + 12 + png.readUInt32BE(at);
    const kind = png.toString('latin1', at + 4, at + 8);
    if (kind === 'IDAT') data.push(png.subarray(at + 8, end - 4));
    else if (kind !== 'IEND') before.push(png.subarray(at, end));
    at = end;
  }
  const chunk = (kind: string, body: Buffer) => {
    const named = Buffer.concat([Buffer.from(kind, 'latin1'), body]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc32(named));
    return Buffer.concat([length, named, sum]);
  };
  return Buffer.concat([
    ...before,
    chunk('IDAT', deflateSync(inflateSync(Buffer.concat(data)), { level: 0 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

/** A scratch board with no story yet, and what a test does with it. */
const scratchBoard = () => {
  const board = scratch('redraw-');
  fs.mkdirSync(path.join(board, 'src'));
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(board, 'node_modules'));
  fs.writeFileSync(path.join(board, 'package.json'), '{ "private": true, "type": "module" }');
  fs.writeFileSync(path.join(board, 'vitest.config.ts'), CONFIG);
  return {
    board,
    draw: (file: string, stories: Readonly<Record<string, string>>, first?: string) =>
      fs.writeFileSync(path.join(board, file), storyFile(stories, first)),
    read: (file: string) => fs.readFileSync(path.join(board, file)),
  };
};

/** Three story files of one story each, which one page runs one after the other: Vitest chooses in which order. */
const BATCH = ['one', 'two', 'three'].map((name) => ({
  file: `src/${name}.stories.tsx`,
  id: `batch--${name}`,
  picture: `test/approved/batch--${name}.png`,
}));

test(
  "--update adds, writes over and leaves the named files' pictures as each compares, and a run that draws nothing writes none",
  WAITED,
  () => {
    const { board, draw, read } = scratchBoard();
    const held = () => fs.readdirSync(path.join(board, 'test/approved'), { recursive: true, encoding: 'utf8' }).sort();

    draw(NAMED, { 'scratch--moves': 'red', 'scratch--stays': 'green', [CANARY]: 'blue' });
    draw(OTHER, { 'other--moves': 'red' });
    assert.equal(runStories(board, ['--update', NAMED, OTHER], HERE), 0, 'the first redraw passes');
    const added = [LIT, LIT_LIGHT, MOVES, STAYS, UNNAMED].map((file) => path.relative('test/approved', file));
    assert.deepEqual(held(), [...added, 'light'].sort(), 'each missing picture is added, the light canary in both themes');

    const again = encodedAgain(read(STAYS));
    assert.ok(!again.equals(read(STAYS)), 'the same pixels in other bytes');
    fs.writeFileSync(path.join(board, STAYS), again);
    const [moves, unnamed] = [read(MOVES), read(UNNAMED)];
    draw(NAMED, { 'scratch--moves': 'yellow', 'scratch--stays': 'green', [CANARY]: 'blue' });
    draw(OTHER, { 'other--moves': 'yellow' });
    assert.equal(runStories(board, ['--update', NAMED], HERE), 0, 'the second redraw passes');
    assert.ok(!read(MOVES).equals(moves), 'the picture that differs is written over');
    assert.ok(read(STAYS).equals(again), 'the picture that matches keeps its bytes');
    assert.ok(read(UNNAMED).equals(unnamed), 'the picture of a file not named keeps its bytes');

    assert.notEqual(runStories(board, [], HERE), 0, 'a run that draws nothing fails on the story that differs');
    assert.ok(read(UNNAMED).equals(unnamed), 'and writes no picture over');
    assert.deepEqual(held(), [...added, 'light'].sort(), 'nor adds one');
  },
);

test('every file of a batch in one page is compared, and redrawn', WAITED, () => {
  const { board, draw, read } = scratchBoard();
  const names = BATCH.map((one) => one.file);
  for (const one of BATCH) {
    draw(one.file, { [one.id]: 'red' });
    assert.equal(runStories(board, ['--update', one.file], HERE), 0, 'each file is approved alone');
  }
  const approved = BATCH.map((one) => read(one.picture));
  for (const one of BATCH) draw(one.file, { [one.id]: 'yellow' });

  assert.notEqual(runStories(board, names, HERE), 0, 'the batch fails');
  const differing = fs.readdirSync(path.join(board, '.vitest/attachments/approved')).filter((file) => file.endsWith('-diff.png'));
  assert.deepEqual(differing.sort(), BATCH.map((one) => `${one.id}-diff.png`).sort(), 'on every story that differs');

  assert.equal(runStories(board, ['--update', ...names], HERE), 0, 'the redraw of the batch passes');
  const kept = BATCH.filter((one, at) => read(one.picture).equals(approved[at] ?? Buffer.alloc(0))).map((one) => one.id);
  assert.deepEqual(kept, [], 'and writes over the picture of every file named');
});

test('REFUSED: a run whose later files were compared against nothing, though every story passed', WAITED, () => {
  const { board, draw } = scratchBoard();
  const names = BATCH.map((one) => one.file);
  for (const one of BATCH) {
    draw(one.file, { [one.id]: 'red' });
    assert.equal(runStories(board, ['--update', one.file], HERE), 0, 'each file is approved alone');
  }
  assert.equal(runStories(board, names, HERE), 0, 'the batch matches');
  for (const one of BATCH) draw(one.file, { [one.id]: 'red' }, 'vi.useRealTimers();\nDate.now = () => 1;');
  assert.notEqual(runStories(board, names, HERE), 0, 'each file leaves the clock stopped, so the third is not compared');
});
