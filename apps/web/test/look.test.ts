/**
 * The look's own parts are a group with one door (`src/components/look`): every part has its stories beside it, no file of `src`
 * outside the folder reaches past the door, and the board's CLAUDE.md (`apps/web/CLAUDE.md`, *The look's parts*) names every
 * part the door exports. Each rule is run on a fixture that breaks it, then on the tree.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boardSources, ours } from './ours.ts';
import { storyless } from './stories.ts';

const WEB = path.join(import.meta.dirname, '..');
const SRC = path.join(WEB, 'src');
const LOOK = path.join(SRC, 'components', 'look');
/** The look's folder, from the workspace root, as the board's rules name a file. */
const LOOK_FROM_ROOT = 'apps/web/src/components/look';
/** The board's facts, whose *The look's parts* names every part. */
const FACTS = path.join(WEB, 'CLAUDE.md');

/**
 * Each part among `names`, the files of the look's folder, that has no stories beside it, by its name: the board's rule
 * (`storyless`, `stories.ts`) on the look's folder, with no baseline and none excused for only composing, since the look always owes.
 */
const lookStoryless = (names: readonly string[]) =>
  storyless(
    names.map((name) => `${LOOK_FROM_ROOT}/${name}`),
    [],
  ).map((file) => path.posix.basename(file, '.tsx')) satisfies string[];

/**
 * Each import in `source`, the text of `file` of `src`, that reaches a file of the look's folder other than its door, by the module
 * it names; none for a file of the folder itself.
 */
export function pastDoor(file: string, source: string) {
  if (file.startsWith('components/look/')) return [] satisfies string[];
  const modules = [...source.matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2]);
  return modules.filter((mod) => {
    const at = mod.startsWith('@/') ? mod.slice(2) : mod.startsWith('.') ? path.posix.join(path.posix.dirname(file), mod) : '';
    return /^components\/look\/(?!index(?:\.ts)?$)./.test(at);
  }) satisfies string[];
}

/** The parts a door's text exports: each name written with a capital then a small letter, a type left out. */
export const partsOf = (door: string) =>
  [...door.matchAll(/export\s*\{([^}]*)\}/g)]
    .flatMap(([, names]) => names.split(','))
    .map((name) => name.trim())
    .filter((name) => /^[A-Z][a-z]\w*$/.test(name)) satisfies string[];

/** Each part of `door` that `facts` does not name in backticks. */
export const untold = (door: string, facts: string) => partsOf(door).filter((part) => !facts.includes(`\`${part}\``)) satisfies string[];

/** The kit's `parts` that `source` imports, each by its name, whatever it is imported as. */
const kitParts = (source: string, parts: readonly string[]) =>
  [...source.matchAll(/\b(?:import|export)\s*(?!type\b)([^;'"]*?)\s*from\s*['"]ui\/ds(?:\/components\/(\w+))?['"]/g)].flatMap(
    ([, names = '', file]) => {
      const isOne = (name: string) => parts.includes(name);
      const named = (/\{([^}]*)\}/.exec(names)?.[1] ?? '').split(',').map((name) => name.trim().split(/\s+as\s+/)[0] ?? '');
      const whole = names.replace(/\{[^}]*\}/, '');
      const takesAll = file === undefined ? whole.includes('*') : isOne(file) && (/[\w*]/.test(whole) || named.includes('default'));
      return [...named.filter(isOne), ...(takesAll ? [file ?? '*'] : [])];
    },
  ) satisfies string[];

/** The kit's dialogs that `source` imports, which `CutDialog` alone draws. */
export const kitDialogs = (source: string) => kitParts(source, ['Dialog', 'Modal', 'ModalDialog']);

/** The kit's grown surface where `source` imports it, which `CutGrow` alone draws. */
export const grownSurfaces = (source: string) => kitParts(source, ['GrowSurface']);

/** The board's own files, its stories included, whose source `found` finds something in. */
const drawnBy = (found: (source: string) => readonly string[]) =>
  filesUnder(SRC)
    .filter((file) => /\.tsx?$/.test(file) && ours(`src/${file}`))
    .filter((file) => found(fs.readFileSync(path.join(SRC, file), 'utf8')).length > 0);

/** Every file under `dir`, by its path from `dir`. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function filesUnder(dir: string, from = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const at = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(at, from) : [path.relative(from, at).split(path.sep).join('/')];
  });
}

describe("the look's door: every part with its stories, no import past the door, and every part the door exports named by the board's CLAUDE.md", () => {
  test('REFUSED: a part of the look with no story', () => {
    const shipped = fs.readdirSync(LOOK);
    assert.ok(shipped.includes('CutFrame.tsx') && shipped.includes('index.ts'), 'the folder is read');
    assert.deepEqual(lookStoryless([...shipped, 'Extra.tsx']), ['Extra'], 'a part added with no stories is named');
    assert.deepEqual(
      lookStoryless(['Extra.tsx', 'Extra.stories.tsx', 'cut.ts', 'index.ts']),
      [],
      'stories beside it, and a file that is no part',
    );
    assert.deepEqual(lookStoryless(shipped), [], 'every shipped part has its stories');
  });
  test('REFUSED: an import past the door of the look', () => {
    assert.deepEqual(pastDoor('components/run/WaitingCard.tsx', "import { CutFrame } from '../look/CutFrame';"), ['../look/CutFrame']);
    assert.deepEqual(pastDoor('routes/runs.index.tsx', "import { Plate } from '@/components/look/Plate';"), ['@/components/look/Plate']);
    assert.deepEqual(pastDoor('routes/x.tsx', "const cut = await import('../components/look/cut.ts');"), ['../components/look/cut.ts']);
    assert.deepEqual(pastDoor('routes/x.tsx', "import { Plate } from '../components/look';\nimport { cn } from '@/lib/look/cut';"), []);
    assert.deepEqual(pastDoor('components/x.tsx', "import { Plate } from './look/index';"), []);
    assert.deepEqual(pastDoor('components/look/CutButton.tsx', "import { cutRing } from './cut';"), [], 'a part reaches its siblings');
    const files = filesUnder(SRC).filter((file) => /\.tsx?$/.test(file) && ours(`src/${file}`));
    assert.ok(files.includes('components/run/WaitingCard.tsx'), 'the source is read');
    const through = files.filter((file) =>
      /from '(?:\.\.?\/look|\.\.\/components\/look|@\/components\/look)'/.test(fs.readFileSync(path.join(SRC, file), 'utf8')),
    );
    assert.ok(through.length >= 4, `the pages take the look through its door: ${through.join(', ')}`);
    for (const file of files)
      assert.deepEqual(pastDoor(file, fs.readFileSync(path.join(SRC, file), 'utf8')), [], `${file} goes through the door`);
  });
  test("REFUSED: a part the door exports that the board's CLAUDE.md does not name", () => {
    const door = fs.readFileSync(path.join(LOOK, 'index.ts'), 'utf8');
    const facts = fs.readFileSync(FACTS, 'utf8');
    assert.deepEqual(
      partsOf("export { cutRing, type CutSize } from './cut';\nexport { CutFrame, FRAMED_ROW, type FrameHue } from './CutFrame';"),
      ['CutFrame'],
    );
    assert.ok(partsOf(door).length >= 12, `the door's parts are read: ${partsOf(door).join(', ')}`);
    assert.deepEqual(untold(`${door}export { Extra } from './Extra';\n`, facts), ['Extra'], 'a part the facts do not name is said');
    assert.deepEqual(untold(door, facts), [], 'the facts name every part the door exports');
    for (const name of fs.readdirSync(LOOK).filter((name) => /^[A-Z]\w*\.tsx$/.test(name)))
      assert.ok(door.includes(`from './${name.slice(0, -4)}'`), `${name}, a part of the folder, is exported by the door`);
  });
});

/**
 * Each focus ring written in `source`, the text of a file that draws a cut: a ring utility behind a focus state, and the kit's
 * `focusRing`, which writes them. A clip to the cut shape takes such a ring off the two cut corners, so a box drawn in a cut lights
 * its own edge in that shape instead (`CutField`, `CutFrame`), or draws a band beside it (`cutRing`). A ground named `bg-ring` is
 * none, and the word in a doc comment is none: a ring is read behind its state alone.
 */
export const ringedCut = (source: string) =>
  [
    ...(source.match(/(?<![\w-])(?:[\w/[\]-]+-)?focus(?:-visible|-within)?(?:\/[\w-]+)?:ring[\w[\]/.-]*/g) ?? []),
    ...(source.match(/\bfocusRing\(/g) ?? []),
  ] satisfies string[];

/**
 * Each cut written in `source`, a file's text: a clip path in either spelling, a polygon, a corner's shape (a bevel is a cut), and a call
 * of the look's cut geometry. A cut is the look's own, drawn by its parts (`src/components/look`), so a file outside it that writes one
 * is cutting by hand, where a part keeps the edge along the diagonal and what it holds inside it.
 */
export const handCuts = (source: string) =>
  (source.match(/clipPath|clip-path|corner-shape|cornerShape|polygon\(|\bcut(?:Shape|Ring|Points|Edge|Hold)\(/g) ?? []) satisfies string[];

/** The one file that draws the failure box, by its path from the board's root. */
const FAILURE_BOX = '../../packages/ui/src/parts/FailureBox.tsx';

/**
 * Each failure box drawn by hand in `source`, a file's text: the failure's edge and its container's ground written together, in one
 * class string or in the strings of one call, whichever comes first.
 */
export const handFailures = (source: string) =>
  (source.match(
    /(?<![\w-])(?:border-failure(?![\w/-])[^<>;]*?(?<![\w-])bg-failure-container|bg-failure-container(?![\w/-])[^<>;]*?(?<![\w-])border-failure)(?![\w/-])/g,
  ) ?? []) satisfies string[];

/** The files of `src` that may import Motion: the look's motion parts, and the file that loads its features, by their paths from `src`. */
const MOTION_FILES = ['../../packages/ui/src/parts/Moving.tsx', 'src/components/look/MotionRoot.tsx', 'src/lib/motionFeatures.ts'];

/**
 * Each file of `sources`, texts by their path from `src`, that imports Motion (`motion` or `framer-motion`) and is neither of
 * `MOTION_FILES`.
 */
export const motionOutside = (sources: Readonly<Record<string, string>>) =>
  Object.keys(sources).filter(
    (file) =>
      !MOTION_FILES.includes(file) && /(?:from\s*|import\s*\(?\s*)['"](?:motion|framer-motion)(?:\/[\w-]+)*['"]/.test(sources[file] ?? ''),
  ) satisfies string[];

/** The one file that writes a grain's tile, by its path from `src`. */
const GRAIN = 'components/look/grain.css';

/** Each file of `sources`, texts by their path from `src`, that writes a noise tile and is not the look's grain. */
export const tilesOutside = (sources: Readonly<Record<string, string>>) =>
  Object.keys(sources).filter((file) => file !== GRAIN && sources[file]?.includes('feTurbulence')) satisfies string[];

/**
 * Whether `css`, an entry stylesheet, reads the look's grain: it imports it, above its first at-rule that is no import, under which
 * the build drops an import without a word.
 */
export function readsGrain(css: string) {
  const at = css.search(/@import\s*['"]\.\/components\/look\/grain\.css['"]\s*;/);
  const other = css.search(/^@(?!import\b)[a-z-]+/m);
  return at !== -1 && (other === -1 || at < other);
}

/** A quiet grain's specks by the red, green and blue its tile's colour matrix gives every pixel. */
const SPECKS: Readonly<Record<string, string>> = { '0,0,0': 'ink', '1,1,1': 'white' };

/** The specks of the quiet tile `rules` writes, `ink` or `white`; `unread` where it writes none, or one of another colour. */
const specksOf = (rules: string) => {
  const tile = /--grain-quiet\s*:\s*url\(\s*['"]([^'"]+)['"]\s*\)/.exec(rules)?.[1] ?? '';
  const values = /<feColorMatrix[^>]*\svalues="([^"]+)"/.exec(decodeURIComponent(tile))?.[1]?.trim().split(/\s+/) ?? [];
  return SPECKS[[values[4], values[9], values[14]].join(',')] ?? 'unread';
};

/**
 * The specks of the quiet grain in each scheme, as `css`, the look's grain, writes them: the light scheme's above the dark
 * scheme's media rule, the dark one's inside it, which ends above the rule that draws the quiet grain. `unread` for both where either
 * mark is missing.
 */
export function quietSpecks(css: string) {
  const dark = css.search(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/);
  const drawn = css.search(/\[data-grain\s*=\s*['"]quiet['"]\s*\]/);
  if (dark === -1 || drawn < dark) return { light: 'unread', dark: 'unread' } satisfies { light: string; dark: string };
  return { light: specksOf(css.slice(0, dark)), dark: specksOf(css.slice(dark, drawn)) } satisfies { light: string; dark: string };
}

describe("the cut and the grain in the board's source: no ring a clip breaks, the composer's cut field, the grain's tiles, its import and its specks", () => {
  test('REFUSED: a focus ring in a file that draws a cut: a clip takes a rectangular ring off the two cut corners', () => {
    assert.deepEqual(ringedCut("'ring-1 ring-outline-variant ring-inset focus-within:ring-2 focus-within:ring-alive'"), [
      'focus-within:ring-2',
      'focus-within:ring-alive',
    ]);
    assert.deepEqual(ringedCut("cn('inline-flex', focusRing())"), ['focusRing(']);
    assert.deepEqual(
      ringedCut("'absolute -inset-[5px] bg-ring group-data-focus-visible/cut:block' /* its focus ring */"),
      [],
      'neither a ground nor the word',
    );
    assert.deepEqual(ringedCut("'data-focus-visible:ring-3 group-focus-visible/send:ring-ring/50'"), [
      'data-focus-visible:ring-3',
      'group-focus-visible/send:ring-ring/50',
    ]);
    const drawing = filesUnder(SRC).filter(
      (file) => /\.tsx?$/.test(file) && /\bcut(?:Shape|Ring)\(/.test(fs.readFileSync(path.join(SRC, file), 'utf8')),
    );
    assert.ok(drawing.includes('components/look/CutIconPress.tsx'), `the files that draw a cut are read: ${drawing.join(', ')}`);
    for (const file of drawing)
      assert.deepEqual(ringedCut(fs.readFileSync(path.join(SRC, file), 'utf8')), [], `${file} draws a ring the cut would break`);
  });
  test("REFUSED: a cut written by hand outside the look's parts: the look draws every cut, its edge and what it holds", () => {
    assert.deepEqual(handCuts('<div style={{ clipPath: cutShape(10) }} />'), ['clipPath', 'cutShape(']);
    assert.deepEqual(
      handCuts("'[clip-path:polygon(0_0)]' cutRing(10, 2, 3) cutPoints(10) cutEdge(10, 1) cutHold(10, 2)"),
      ['clip-path', 'polygon(', 'cutRing(', 'cutPoints(', 'cutEdge(', 'cutHold('],
      'every other spelling of a cut is found',
    );
    assert.deepEqual(
      handCuts("'[corner-shape:bevel]' style={{ cornerShape: 'bevel' }}"),
      ['corner-shape', 'cornerShape'],
      'a bevelled corner',
    );
    assert.deepEqual(handCuts("'bg-surface-container-highest px-3.5 py-2.5'"), [], 'a plain class string is none');
    const sources = filesUnder(SRC).filter((file) => !file.startsWith('components/look/') && ours(`src/${file}`));
    assert.ok(sources.includes('components/conversation/Said.tsx'), `the files outside the look are read: ${sources.length}`);
    for (const file of sources)
      assert.deepEqual(handCuts(fs.readFileSync(path.join(SRC, file), 'utf8')), [], `${file} cuts by hand: take the look's part`);
  });
  test('REFUSED: a failure box drawn by hand: one part draws its edge over its ground', () => {
    assert.equal(handFailures('<div className="space-y-1 border border-failure bg-failure-container px-3 py-2">').length, 1);
    assert.equal(handFailures("cn('bg-failure-container p-2', refused && 'border border-failure')").length, 1, 'in two strings of a call');
    assert.deepEqual(handFailures('<i className="border-l-2 border-failure" /><b className="bg-failure-container" />'), [], 'two elements');
    const drawing = boardSources(WEB).filter((file) => handFailures(fs.readFileSync(path.join(WEB, file), 'utf8')).length > 0);
    assert.deepEqual(drawing, [FAILURE_BOX], 'take FailureBox or Refusal of ui/parts');
  });
  test("REFUSED: a dialog drawn without the look's CutDialog, the board's one dialog", () => {
    assert.deepEqual(kitDialogs("import { Body, ModalDialog } from 'ui/ds';"), ['ModalDialog']);
    assert.deepEqual(kitDialogs("import {\n  Dialog as Box,\n  Modal,\n} from 'ui/ds/components/Dialog';"), ['Dialog', 'Modal']);
    assert.deepEqual(kitDialogs("import Modal from 'ui/ds/components/Modal';"), ['Modal'], 'its default export');
    assert.deepEqual(kitDialogs("import { default as Box } from 'ui/ds/components/Dialog';"), ['Dialog'], 'the same, by its name');
    assert.deepEqual(kitDialogs("import * as ds from 'ui/ds';"), ['*'], 'the whole kit');
    assert.deepEqual(kitDialogs("import './a.css';\nimport Button from 'ui/ds/components/Button';"), []);
    assert.deepEqual(kitDialogs("import { GrowSurface, SideSheet } from 'ui/ds';\nimport { CutDialog } from '@/components/look';"), []);
    assert.deepEqual(drawnBy(kitDialogs), ['components/look/CutDialog.tsx'], 'only the look draws the kit dialog');
  });
  test("REFUSED: a surface that grows drawn without the look's CutGrow, a story's included", () => {
    assert.deepEqual(grownSurfaces("import { Button, GrowSurface, GrowTrigger } from 'ui/ds';"), ['GrowSurface']);
    assert.deepEqual(grownSurfaces("import { GrowSurface as Plate } from 'ui/ds';"), ['GrowSurface'], 'by another name');
    assert.deepEqual(grownSurfaces("import GrowSurface from 'ui/ds/components/GrowSurface';"), ['GrowSurface'], 'its default export');
    assert.deepEqual(grownSurfaces("import { GrowSurface } from 'ui/ds/components/GrowSurface';"), ['GrowSurface'], 'from its own file');
    assert.deepEqual(
      grownSurfaces("import { extendGrowSurfaceRecipe, GrowSurfaceRecipeContext } from 'ui/ds/components/GrowSurface';"),
      [],
    );
    assert.deepEqual(drawnBy(grownSurfaces), ['components/look/CutGrow.tsx'], 'take CutGrow, or CutDialog for what cannot be taken back');
  });
  test("a field drawn in a cut takes the look's cut field, and the send beside it the look's cut icon press", () => {
    const composer = fs.readFileSync(path.join(SRC, 'components', 'conversation', 'Composer.tsx'), 'utf8');
    assert.match(
      composer,
      /import\s*\{[^}]*\bCutField\b[^}]*\bCutIconPress\b[^}]*\}\s*from\s*'@\/components\/look'/,
      'the field and the send through the door',
    );
    assert.match(composer, /<CutField\s+size=\{COMPOSER_CUT\}/, 'its edge is drawn in its cut, never a ring a clip breaks');
    assert.match(composer, /<CutIconPress\s+cut=\{COMPOSER_CUT\}/, 'the send in the same cut, its ring a band in it');
    assert.doesNotMatch(composer, /ring-outline-variant|ring-inset/, 'and no rectangular edge is left on it');
  });
  test("REFUSED: Motion imported outside the look's motion parts", () => {
    const sources = Object.fromEntries(
      boardSources(WEB)
        .filter((file) => /\.tsx?$/.test(file))
        .map((file) => [file, fs.readFileSync(path.join(WEB, file), 'utf8')]),
    );
    assert.ok(
      MOTION_FILES.every((file) => file in sources),
      'the motion files are read',
    );
    assert.deepEqual(motionOutside({ 'components/inbox/X.tsx': "import { m } from 'motion/react';" }), ['components/inbox/X.tsx']);
    assert.deepEqual(motionOutside({ 'routes/x.tsx': "import { motion } from 'framer-motion';" }), ['routes/x.tsx']);
    assert.deepEqual(motionOutside({ 'routes/x.tsx': "const features = await import('motion/react');" }), ['routes/x.tsx']);
    assert.deepEqual(
      motionOutside({
        '../../packages/ui/src/parts/Moving.tsx': "import { m } from 'motion/react';",
        'src/lib/motionFeatures.ts': "export { domMax } from 'motion/react';",
      }),
      [],
    );
    assert.deepEqual(motionOutside(sources), [], "only the look's motion parts and its features file import Motion");
  });
  test("REFUSED: a grain's tile written outside the look's grain, which holds three, each once", () => {
    const sources = Object.fromEntries(
      filesUnder(SRC)
        .filter((file) => /\.(?:tsx?|css)$/.test(file) && ours(`src/${file}`))
        .map((file) => [file, fs.readFileSync(path.join(SRC, file), 'utf8')]),
    );
    assert.ok('styles.css' in sources && 'components/look/Sticker.tsx' in sources, 'the source is read');
    assert.deepEqual(tilesOutside({ ...sources, 'components/run/WaitingCard.tsx': "url('data:image/svg+xml,<feTurbulence/>')" }), [
      'components/run/WaitingCard.tsx',
    ]);
    assert.deepEqual(tilesOutside(sources), [], 'no page and no part writes a tile of its own');
    const grain = sources[GRAIN] ?? '';
    assert.equal(grain.split('feTurbulence').length - 1, 3, "the quiet one's in each scheme, and the label's");
    for (const name of ['--grain-quiet', '--grain-label'])
      assert.equal(grain.split(`var(${name})`).length - 1, 1, `${name} is drawn by one rule`);
    assert.equal(grain.split('--grain-label:').length - 1, 1, "a label's tile is the same in both schemes");
    assert.equal(grain.split('--grain-quiet:').length - 1, 2, 'a quiet tile is written for each scheme');
  });
  test('REFUSED: an entry stylesheet that imports the grain under another at-rule, or not at all', () => {
    const grain = "@import './components/look/grain.css';";
    assert.equal(readsGrain(`@import 'tailwindcss';\n${grain}\n@custom-variant dark {\n}\n`), true);
    assert.equal(readsGrain(`@import 'tailwindcss';\n@custom-variant dark {\n}\n${grain}\n`), false, 'the build drops it there');
    assert.equal(readsGrain("@import 'tailwindcss';\n@layer base {\n}\n"), false, 'no import');
    assert.equal(readsGrain("@import\n  './components/look/grain.css'\n;\n@layer base {\n}\n"), true, 'across line breaks');
    assert.equal(readsGrain(fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8')), true, 'the board reads it');
  });
  test('REFUSED: a quiet grain whose specks are ink in the dark scheme or white in the light one', () => {
    const grain = fs.readFileSync(path.join(SRC, GRAIN), 'utf8');
    const [light, dark] = [...grain.matchAll(/--grain-quiet\s*:\s*(url\([^)]+\))/g)].map((found) => found[1] ?? '');
    assert.ok(light && dark && light !== dark, 'the grain writes a quiet tile for each scheme');
    const swapped = grain.replace(light, '<light>').replace(dark, light).replace('<light>', dark);
    assert.deepEqual(quietSpecks(swapped), { light: 'white', dark: 'ink' }, 'the two swapped are read as swapped');
    assert.deepEqual(quietSpecks(grain.replace(/\[data-grain\s*=\s*'quiet'\s*\]/, '[data-grain]')), {
      light: 'unread',
      dark: 'unread',
    });
    assert.deepEqual(quietSpecks(grain), { light: 'ink', dark: 'white' }, 'ink specks in the light scheme, light ones in the dark');
  });
});
