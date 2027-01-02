/**
 * The board's source writes no radius of its own but the few that are round by what they draw: the kit's corners are all square
 * (DESIGN.md, *Shape*), so a frame, a panel, a button, a tag, a field and a node write none. A sticker's corner is `rounded-sticker`, her
 * face's `rounded-face`, and a dot, a face, a ring or a spinner is `rounded-full`, each `KEPT` in its file alone with its reason.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { boardSources } from './ours.ts';

const WEB = path.resolve(import.meta.dirname, '..');

const SIDES = 's|e|t|r|b|l|ss|se|es|ee|tl|tr|br|bl';

/**
 * The ways a radius is written, each a family: a Tailwind radius utility as a whole token under any variant or `!`, and a radius
 * style (a CSS property, a React style key or a prop of a library) whose value is not 0.
 */
export const RADIUS: Record<string, RegExp> = {
  class: new RegExp(
    String.raw`(?<=^|[\s"'\x60{:!])!?rounded(?:-(?:${SIDES})(?=-|[\s"'\x60}):!]|$))?(?:-(?:\[[^\]\s]*\]|\(--[\w-]+\)|[\w-]+))?!?(?=$|[\s"'\x60}):!])`,
    'gm',
  ),
  style:
    /(?<![\w-])(?:border(?:-(?:top|bottom|start|end|left|right)){0,2}-radius|\w*[Bb]order\w*Radius)\s*[:=]\s*(?!\{?\s*['"]?0(?:px)?['"]?(?:[\s,;}]|$))\{?\s*[^\s,;}]+/g,
};

/** `text` with each comment that opens its line, `//` to its end or a block to its close, written as spaces, so every place holds. */
export function codeOf(text: string) {
  const blank = (comment: string) => comment.replace(/[^\n]/g, ' ');
  return text.replace(/^([ \t]*)(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/gm, (_, indent: string, comment: string) => indent + blank(comment));
}

/**
 * Every radius written outside a comment of `text`, in the order written.
 * @param text the source to read
 * @param families the families to look for, all of them unless told
 */
export function radiusAt(text: string, families: Record<string, RegExp> = RADIUS) {
  const code = codeOf(text);
  return Object.values(families)
    .flatMap((family) => [...code.matchAll(family)])
    .sort((a, b) => a.index - b.index)
    .map((m) => {
      const before = code.slice(0, m.index).split('\n');
      return { radius: m[0].replace(/^!/, ''), at: `${before.length}:${before.at(-1)!.length + 1}` };
    });
}

/** A radius kept: the file that writes it, the radius whole as written, and what it is round by. */
export interface Kept {
  file: string;
  radius: string;
  why: string;
}

const STICKER =
  "A sticker carries a number and is the look's one rounded tile (DESIGN.md, Shape); its corner is the theme's --radius-sticker.";
const DOT = 'A dot that shows a state is round by what it draws (DESIGN.md, Shape).';
const BEVEL =
  "A cut drawn as a bevelled corner: the kit grows a surface from its button's computed corner, which a clip is no part of (DESIGN.md, Shape).";
const FACE = 'A face and the ring around it are round by what they draw.';

/** The radii kept, each valid in its file alone. */
export const KEPT: Kept[] = [
  { file: 'src/components/look/Sticker.tsx', radius: 'rounded-sticker', why: STICKER },
  { file: 'src/components/look/Plate.tsx', radius: 'rounded-sticker', why: STICKER },
  { file: 'src/components/look/StatTile.tsx', radius: 'rounded-sticker', why: STICKER },
  { file: 'src/components/look/dialog.recipe.ts', radius: 'rounded-tr-[18px]', why: BEVEL },
  { file: 'src/components/look/dialog.recipe.ts', radius: 'rounded-tr-[11px]', why: BEVEL },
  { file: 'src/components/look/grow.recipe.ts', radius: 'rounded-tr-[16px]', why: BEVEL },
  { file: 'src/components/look/grow.recipe.ts', radius: 'rounded-tr-[12px]', why: BEVEL },
  { file: 'src/components/look/grow.recipe.ts', radius: 'rounded-bl-[8px]', why: BEVEL },
  { file: 'src/components/look/grow.recipe.ts', radius: 'rounded-tr-[0px]', why: "The FAB's cut closed while its menu is open." },
  {
    file: 'src/components/nemia/NemiaRailFace.tsx',
    radius: 'rounded-face',
    why: "Her face's press target keeps its 14 px corner, --radius-face.",
  },
  { file: 'src/components/nemia/NemiaRailFace.tsx', radius: 'rounded-full', why: DOT },
  { file: 'src/components/inbox/InboxSearch.tsx', radius: 'rounded-full', why: DOT },
  { file: 'src/components/factory/ProposalFilters.tsx', radius: 'rounded-full', why: DOT },
  { file: 'src/components/frame/MachineBar.tsx', radius: 'rounded-full', why: DOT },
  { file: 'src/components/look/MarkdownEditorView.tsx', radius: 'rounded-full', why: DOT },
  { file: 'src/components/step/session/SessionPage.tsx', radius: 'rounded-full', why: DOT },
  { file: 'src/components/look/AgentFace.tsx', radius: 'rounded-full', why: FACE },
  { file: 'src/components/agent/FactoryAgentPage.tsx', radius: 'rounded-full', why: FACE },
  { file: 'src/components/look/RunMarks.tsx', radius: 'rounded-full', why: "The round budget ring's focus box follows the ring it wraps." },
];

/**
 * Every radius in `root`'s `src` outside the kit that `kept` does not list for its file, as `file:line:column (radius)`.
 * @param root the board's root
 * @param kept the radii kept
 */
export function radiusIn(root: string, kept: Kept[] = KEPT) {
  return boardSources(root).flatMap((file) =>
    radiusAt(fs.readFileSync(path.join(root, file), 'utf8'))
      .filter(({ radius }) => !kept.some((k) => k.file === file && k.radius === radius))
      .map(({ radius, at }) => `${file}:${at} (${radius})`),
  );
}

/**
 * The entries of `kept` that hold nothing: no reason given, or a radius its file under `root` no longer writes.
 * @param root the board's root
 * @param kept the radii kept
 */
export function idle(root: string, kept: Kept[] = KEPT) {
  return kept
    .filter(({ file, radius, why }) => {
      const at = path.join(root, file);
      return !why.trim() || !fs.existsSync(at) || !radiusAt(fs.readFileSync(at, 'utf8')).some((found) => found.radius === radius);
    })
    .map(({ file, radius }) => `${file} (${radius})`);
}

/** Each form of a radius, as written in a line of the board, what is found and the family that alone finds it. */
const REFUSED: [string, string, string][] = [
  ...[
    'rounded',
    'rounded-sm',
    'rounded-md',
    'rounded-lg',
    'rounded-xl',
    'rounded-4xl',
    'rounded-full',
    'rounded-none',
    'rounded-[4px]',
    'rounded-(--x)',
    'rounded-t-lg',
    'rounded-bl-md',
    'rounded-s-shape-full',
    'rounded-shape-medium',
    'after:rounded-xl',
    'focus-visible:rounded-sm',
    'rounded-sticker',
  ].map((c) => [`<a className="p-2 ${c}">`, c, 'class'] satisfies [string, string, string]),
  ['<a className="p-2 !rounded">', 'rounded', 'class'],
  ['<a className="p-2 rounded-lg!">', 'rounded-lg!', 'class'],
  ['<a style={{ borderRadius: 12 }}>', 'borderRadius: 12', 'style'],
  ['a { border-radius: 4px; }', 'border-radius: 4px', 'style'],
  ['a { border-top-left-radius: 2px; }', 'border-top-left-radius: 2px', 'style'],
  ["<a style={{ borderTopLeftRadius: '2px' }}>", "borderTopLeftRadius: '2px'", 'style'],
  ['<EdgeText labelBgBorderRadius={3} />', 'labelBgBorderRadius={3', 'style'],
  ['<MiniMap nodeBorderRadius={5} />', 'nodeBorderRadius={5', 'style'],
];

/** Text that writes no radius as code: an identifier, prose, a comment, a square corner, a word that only contains the name. */
const SPARED = [
  'rounded.isSuccess',
  'useRounds(runId)',
  "'its percentage, rounded, and when'",
  '/** a rounded tile */',
  '// rounded',
  'grounded',
  'cut-grounded-dark',
  "expect(surface.borderRadius).toBe('0px')",
  '<EdgeText labelBgBorderRadius={0} />',
  '<a style={{ borderRadius: 0 }}>',
  'a { border-radius: 0; }',
  '<MiniMap nodeBorderRadius={0} />',
];

test('REFUSED: a radius is found, where it is, under any variant or as a style; an identifier, prose and a square corner are not', () => {
  for (const [written, radius, family] of REFUSED) {
    const found = radiusAt(`ok\n${written}`);
    const bare = family === 'class' ? radius.replace(/^.*:/, '') : radius;
    const at = written.indexOf(radius) + radius.length - bare.length - (written[written.indexOf(radius) - 1] === '!' ? 1 : 0);
    assert.deepEqual(found, [{ radius: bare, at: `2:${at + 1}` }], written);
  }
  for (const spared of SPARED) assert.deepEqual(radiusAt(spared), [], spared);
});

test('every radius family is needed: the rule built without one finds nothing of what that family alone refuses', () => {
  assert.deepEqual(Object.keys(RADIUS).sort(), [...new Set(REFUSED.map(([, , family]) => family))].sort());
  for (const name of Object.keys(RADIUS)) {
    const rest = Object.fromEntries(Object.entries(RADIUS).filter(([family]) => family !== name));
    for (const [written, , family] of REFUSED)
      assert.equal(radiusAt(written, rest).length, family === name ? 0 : 1, `${written} without ${name}`);
  }
});

/** A board's root in a scratch repository, holding each of `files` by its path from that root. */
function boardOf(files: Record<string, string>) {
  const root = path.join(scratch('corners-'), 'apps', 'web');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
}

test('REFUSED: a radius in any file of src, a stylesheet and a story included; a generated file stays out, a kept radius in its own file alone', () => {
  const root = boardOf({
    'src/routeTree.gen.ts': '<a className="rounded-lg">\n',
    'src/components/ui/y.tsx': '<a className="rounded-lg">\n',
    'src/routes/z.css': 'a { border-radius: 4px }\n',
    '../../packages/ui/styles/more.css': 'a { border-radius: 4px }\n',
    'src/components/look/A.stories.tsx': '<a className="rounded-md">\n',
    'src/components/k.tsx': '<a className="rounded-full">\n',
    'src/components/j.tsx': '<a className="rounded-full">\n',
    'src/lib/clean.ts': 'export const a = "bg-card";\n',
  });
  const kept = [{ file: 'src/components/k.tsx', radius: 'rounded-full', why: 'a reason' }];
  assert.deepEqual(radiusIn(root, kept), [
    '../../packages/ui/styles/more.css:1:5 (border-radius: 4px)',
    'src/components/j.tsx:1:15 (rounded-full)',
    'src/components/look/A.stories.tsx:1:15 (rounded-md)',
    'src/components/ui/y.tsx:1:15 (rounded-lg)',
    'src/routes/z.css:1:5 (border-radius: 4px)',
  ]);
});

test('REFUSED: a radius kept with no reason, or that its file no longer writes', () => {
  const root = boardOf({ 'src/a.tsx': '<a className="rounded-full">\n' });
  const kept = { file: 'src/a.tsx', radius: 'rounded-full', why: 'a reason' };
  assert.deepEqual(idle(root, [kept]), []);
  assert.deepEqual(idle(root, [{ ...kept, why: ' ' }]), ['src/a.tsx (rounded-full)']);
  assert.deepEqual(idle(root, [{ ...kept, radius: 'rounded-sticker' }]), ['src/a.tsx (rounded-sticker)']);
  assert.deepEqual(idle(root, [{ ...kept, file: 'src/gone.tsx' }]), ['src/gone.tsx (rounded-full)']);
  assert.deepEqual(idle(WEB), [], 'take the entry out of KEPT: its file no longer writes that radius');
});

test("the board's source writes no radius but its kept ones", () => {
  assert.deepEqual(
    radiusIn(WEB),
    [],
    'a frame, a panel, a button, a tag and a field are square and write no radius; a sticker writes rounded-sticker; what is round by what it draws is kept in KEPT with its reason',
  );
});
