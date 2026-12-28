/**
 * The board's source names no colour of Tailwind's palette and writes no raw colour (a hex, `rgb()`, `oklch()` and their kin) outside a
 * comment: a ground, an outline or an ink reads a role of the theme, and a hue one of the look's four meanings (`src/lib/meaning.ts`,
 * `packages/ui/styles/meanings.css`), so one class serves both schemes. The stylesheets the package `ui` writes by hand are read with the
 * board's own; the few raw colours no role gives are `KEPT`, each in its file alone, with its reason.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { ours } from './ours.ts';

const WEB = path.resolve(import.meta.dirname, '..');

const FAMILIES = [
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
];

const UTILITIES = [
  'bg',
  'text',
  'border',
  'ring',
  'outline',
  'divide',
  'decoration',
  'fill',
  'stroke',
  'shadow',
  'accent',
  'caret',
  'placeholder',
  'from',
  'via',
  'to',
  '-color',
];

/**
 * A palette family with its shade, as a class or a variable spells it, or a colour utility that ends in white or black, a side or an
 * offset between them included (`border-b-white`, `ring-offset-black`).
 */
const PALETTE = new RegExp(
  `(?<![\\w])(?:${FAMILIES.join('|')})-(?:50|[1-9]00|950)(?![\\w-])|(?<![\\w])(?:${UTILITIES.join('|')})(?:-[a-z]+)*-(?:white|black)(?![\\w-])`,
);

/** Where `text` first names a palette colour, as `line:column` and the words found, or null. */
export function paletteAt(text: string) {
  const m = PALETTE.exec(text);
  if (!m) return null;
  const before = text.slice(0, m.index).split('\n');
  return `${before.length}:${before.at(-1)!.length + 1} (${m[0]})`;
}

/** The folder of the stylesheets `ui` writes by hand, from the board's root. */
const SHEETS = '../../packages/ui/styles';

/** The stylesheet of the meanings' and the diff's colours, from the board's root. */
const MEANINGS = `${SHEETS}/meanings.css`;

/**
 * The files the colour guards read: every `.ts`, `.tsx` and `.css` of `root`'s `src` that is ours, and each stylesheet of `ui`'s beside it,
 * as its path from `root`.
 */
function sources(root: string) {
  const sheets = path.join(root, SHEETS);
  const shared = fs.existsSync(sheets) ? fs.readdirSync(sheets).map((name) => `${SHEETS}/${name}`) : [];
  const own = fs
    .readdirSync(path.join(root, 'src'), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(ts|tsx|css)$/.test(e.name))
    .map((e) => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .filter(ours);
  return [...own, ...shared].sort();
}

/** Every file of `root`'s `src` or `ui`'s stylesheets that names a palette colour, as its path from `root` and where. */
export function paletteIn(root: string) {
  return sources(root).flatMap((file) => {
    const at = paletteAt(fs.readFileSync(path.join(root, file), 'utf8'));
    return at ? [`${file}:${at}`] : [];
  });
}

/**
 * The forms of a raw colour, each a family: a hex of 3, 4, 6 or 8 digits, percent-encoded in a data URI too, never an entity, a private
 * field or a longer hash; and a colour function, a relative one included, never `color-mix(`, which mixes roles, nor a method.
 */
export const RAW: Record<string, RegExp> = {
  hex: /(?:(?<![\w&.$#-])#|%23)(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
  notation: /(?<![\w.$-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g,
};

/** `text` with each comment that opens its line, `//` to its end or `/*` to its close, written as spaces, so every place holds. */
export function codeOf(text: string) {
  const blank = (comment: string) => comment.replace(/[^\n]/g, ' ');
  return text.replace(/^([ \t]*)(\/\*[\s\S]*?\*\/|\/\/[^\n]*)/gm, (_, indent: string, comment: string) => indent + blank(comment));
}

/** The colour that starts at `index` of `code`: a hex as found, a function to its closing bracket on its line. */
function colourAt(code: string, index: number, found: string) {
  if (!found.endsWith('(')) return found;
  let depth = 0;
  for (let i = index; i < code.length && code[i] !== '\n'; i++) {
    if (code[i] === '(') depth++;
    else if (code[i] === ')' && --depth === 0) return code.slice(index, i + 1);
  }
  return found;
}

/** Every raw colour written outside a comment of `text`, in the order written, by the `families` given (all of them unless told). */
export function rawAt(text: string, families: Record<string, RegExp> = RAW) {
  const code = codeOf(text);
  return Object.values(families)
    .flatMap((family) => [...code.matchAll(family)])
    .sort((a, b) => a.index - b.index)
    .map((m) => {
      const before = code.slice(0, m.index).split('\n');
      return { colour: colourAt(code, m.index, m[0]), at: `${before.length}:${before.at(-1)!.length + 1}` };
    });
}

/** A raw colour kept: the file that writes it, from the board's root, the colour whole, and why no role gives it. */
export interface Kept {
  file: string;
  colour: string;
  why: string;
}

/** Why a meaning's colour is written by hand in the stylesheet. */
const MEANING =
  "A meaning's value, written beside the theme since the kit's generator gives no colour of the board's own: DESIGN.md's table of the four meanings, held to it and to contrast by meanings.test.ts.";

/** Why rest's tint is written by hand in the stylesheet. */
const SAGE =
  "Rest's tint, sage, written beside the theme as the meanings are: DESIGN.md's Rest bullet, held to it and to contrast by meanings.test.ts; the theme's outline is a line, too light under white ink.";

/** Why a diff's tint is written by hand in the stylesheet. */
const DIFF =
  "A tint of for and against, green for (what a diff adds, a rule allowed, a move good for a person) and rose against, written beside the theme as the meanings are: DESIGN.md's table under For and against, held to it and to contrast by meanings.test.ts, drawn only by the look's Diff and ForAgainst parts.";

/** The raw colours no role gives yet, each valid in its file alone. */
export const KEPT: Kept[] = [
  { file: MEANINGS, colour: '#0c1416', why: MEANING },
  { file: MEANINGS, colour: '#0d0d0d', why: MEANING },
  { file: MEANINGS, colour: '#141300', why: MEANING },
  { file: MEANINGS, colour: '#2f3031', why: MEANING },
  { file: MEANINGS, colour: '#45218a', why: MEANING },
  { file: MEANINGS, colour: '#4d4800', why: MEANING },
  { file: MEANINGS, colour: '#5e00c1', why: MEANING },
  { file: MEANINGS, colour: '#676000', why: MEANING },
  { file: MEANINGS, colour: '#6b6e72', why: SAGE },
  { file: MEANINGS, colour: '#7732d9', why: MEANING },
  { file: MEANINGS, colour: '#9aa3ad', why: SAGE },
  { file: MEANINGS, colour: '#a9aaa8', why: MEANING },
  { file: MEANINGS, colour: '#c4a8ff', why: MEANING },
  { file: MEANINGS, colour: '#e9ddff', why: MEANING },
  { file: MEANINGS, colour: '#ecdcff', why: MEANING },
  { file: MEANINGS, colour: '#f2f0f1', why: MEANING },
  { file: MEANINGS, colour: '#f5e61a', why: MEANING },
  { file: MEANINGS, colour: '#f5e61b', why: MEANING },
  { file: MEANINGS, colour: '#ffffff', why: MEANING },
  { file: MEANINGS, colour: '#0f2c1c', why: DIFF },
  { file: MEANINGS, colour: '#1f5c38', why: DIFF },
  { file: MEANINGS, colour: '#74db9c', why: DIFF },
  { file: MEANINGS, colour: '#36141c', why: DIFF },
  { file: MEANINGS, colour: '#6d2537', why: DIFF },
  { file: MEANINGS, colour: '#f3a5b6', why: DIFF },
  { file: MEANINGS, colour: '#e3f6e9', why: DIFF },
  { file: MEANINGS, colour: '#9fdcb3', why: DIFF },
  { file: MEANINGS, colour: '#126135', why: DIFF },
  { file: MEANINGS, colour: '#fbe6ea', why: DIFF },
  { file: MEANINGS, colour: '#f2b8c4', why: DIFF },
  { file: MEANINGS, colour: '#a3264a', why: DIFF },
];

/** The two hues the for-and-against tints take, in degrees: green for what is added or for, rose for what is removed or against. */
const DIFF_HUES = [
  [120, 160],
  [330, 360],
] as const;

/** A hex colour's hue, in degrees from 0 to 360; 0 for a grey. */
export function hueOf(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];
  const top = Math.max(r, g, b);
  const span = top - Math.min(r, g, b);
  if (span === 0) return 0;
  const sector = top === r ? ((g - b) / span) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return (sector * 60 + 360) % 360;
}

/** The entries of `kept` that are a diff's tint and stand in neither of the two hues: a third hue, which a diff never takes. */
export function thirdHue(kept: Kept[] = KEPT) {
  return kept
    .filter(({ why, colour }) => why === DIFF && !DIFF_HUES.some(([from, to]) => hueOf(colour) >= from && hueOf(colour) <= to))
    .map(({ file, colour }) => `${file} (${colour}, ${Math.round(hueOf(colour))}°)`);
}

/** The files that may name a for-and-against tint: the stylesheet that writes it, and the look's two parts that draw it. */
const TINTED = [MEANINGS, 'src/components/look/Diff.tsx', 'src/components/look/ForAgainst.tsx'];

/**
 * Every file of `root`'s `src` or `ui`'s stylesheets that names a diff's tint (`--diff-*`, or a class `*-diff-added*`, `*-diff-removed*`)
 * and is no file of `TINTED`.
 */
export function tintsOutside(root: string) {
  return sources(root).filter(
    (file) => !TINTED.includes(file) && /--diff-|-diff-(?:added|removed)/.test(fs.readFileSync(path.join(root, file), 'utf8')),
  );
}

/** Every raw colour in `root`'s `src` or `ui`'s stylesheets that `kept` does not list for its file, as `file:line:column (colour)`. */
export function rawIn(root: string, kept: Kept[] = KEPT) {
  return sources(root).flatMap((file) =>
    rawAt(fs.readFileSync(path.join(root, file), 'utf8'))
      .filter(({ colour }) => !kept.some((k) => k.file === file && k.colour === colour))
      .map(({ colour, at }) => `${file}:${at} (${colour})`),
  );
}

/** The entries of `kept` that hold nothing: no reason given, or a colour its file under `root` no longer writes. */
export function idle(root: string, kept: Kept[] = KEPT) {
  return kept
    .filter(({ file, colour, why }) => {
      const at = path.join(root, file);
      return !why.trim() || !fs.existsSync(at) || !rawAt(fs.readFileSync(at, 'utf8')).some((found) => found.colour === colour);
    })
    .map(({ file, colour }) => `${file} (${colour})`);
}

test('REFUSED: a palette colour is found, where it is, under any variant; a role of the theme and prose that names a hue are not', () => {
  const refused: [string, string][] = [
    ['bg-amber-100', 'amber-100'],
    ['dark:hover:border-neutral-700/50', 'neutral-700'],
    ['text-white', 'text-white'],
    ['!border-white', 'border-white'],
    ['bg-black/10', 'bg-black'],
    ['border-b-white', 'border-b-white'],
    ['ring-offset-black/20', 'ring-offset-black'],
    ['inset-shadow-black', 'shadow-black'],
    ['hover:drop-shadow-white', 'shadow-white'],
    ['fill-amber-400', 'amber-400'],
    ['var(--color-neutral-400)', 'neutral-400'],
    ['var(--color-white)', '-color-white'],
    ['bg-slate-50', 'slate-50'],
  ];
  for (const [cls, word] of refused) {
    const line = `<a className="p-2 ${cls}">`;
    assert.equal(paletteAt(`ok\n${line}`), `2:${line.indexOf(word) + 1} (${word})`, cls);
  }
  for (const allowed of [
    'bg-yours text-on-yours',
    'border-outline-variant',
    'bg-surface-container-highest',
    'whitespace-nowrap',
    'text-on-surface-variant',
    'bg-background',
    'the amber banner, on white, is yours; a red that is no failure',
    'gap-100 scale-950 text-whiteboard',
    'border-b-whiteish text-on-black-ish to-blacksmith',
  ])
    assert.equal(paletteAt(allowed), null, allowed);
});

test('REFUSED: a palette colour in any file of src, a stylesheet included; a generated file alone stays out', () => {
  const root = scratch('palette-');
  for (const file of ['src/routeTree.gen.ts', 'src/components/ui/y.tsx', 'src/routes/z.css', 'src/lib/clean.ts']) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), file.endsWith('clean.ts') ? 'export const a = "bg-card";\n' : 'a { b: "bg-red-500" }\n');
  }
  assert.deepEqual(paletteIn(root), ['src/components/ui/y.tsx:1:12 (red-500)', 'src/routes/z.css:1:12 (red-500)']);
});

test("the board's source names no palette colour: a role of the theme, or a meaning's form", () => {
  assert.deepEqual(
    paletteIn(WEB),
    [],
    'give each a role of the theme (bg-surface-container-low, border-outline, text-on-surface-variant) or a form of src/lib/meaning.ts, whose roles packages/ui/styles/meanings.css writes',
  );
});

/** Each form of a raw colour, as written in a line of the board, the colour found and the family that alone finds it. */
const RAW_REFUSED: [string, string, string][] = [
  ['<a className="bg-[#fff]">', '#fff', 'hex'],
  ['<a className="bg-[#ffffff80]">', '#ffffff80', 'hex'],
  ['<a className="text-[#1A2B3C]">', '#1A2B3C', 'hex'],
  ["<a style={{ color: '#abcd' }}>", '#abcd', 'hex'],
  ['<path fill="#000" />', '#000', 'hex'],
  ['a { color: var(--x, #fff); }', '#fff', 'hex'],
  ['a { background: color-mix(in srgb, #fff 5%, transparent); }', '#fff', 'hex'],
  ['url("data:image/svg+xml,<svg fill=%22%23000%22/>")', '%23000', 'hex'],
  ['a { color: #fff; }', '#fff', 'hex'],
  ['<stop stopColor="rgb(0 0 0)" />', 'rgb(0 0 0)', 'notation'],
  ['<a className="bg-[rgb(0_0_0)]">', 'rgb(0_0_0)', 'notation'],
  ['a { color: rgba(0, 0, 0, 0.5); }', 'rgba(0, 0, 0, 0.5)', 'notation'],
  ['a { color: hsl(210 40% 50%); }', 'hsl(210 40% 50%)', 'notation'],
  ['a { color: hsla(210, 40%, 50%, 0.5); }', 'hsla(210, 40%, 50%, 0.5)', 'notation'],
  ['a { color: hwb(0 0% 0%); }', 'hwb(0 0% 0%)', 'notation'],
  ['a { color: lab(50% 0 0); }', 'lab(50% 0 0)', 'notation'],
  ['a { color: lch(50% 0 0); }', 'lch(50% 0 0)', 'notation'],
  ['a { color: oklab(0.5 0 0); }', 'oklab(0.5 0 0)', 'notation'],
  ['  --chart-1: oklch(0.87 0 0);', 'oklch(0.87 0 0)', 'notation'],
  ['<a className="bg-[oklch(from_var(--primary)_0.93_calc(c*0.4)_h)]">', 'oklch(from_var(--primary)_0.93_calc(c*0.4)_h)', 'notation'],
  ['a { color: color(display-p3 1 0 0); }', 'color(display-p3 1 0 0)', 'notation'],
];

/** Text that names no raw colour as code: a role, a mix of roles, a fragment, an entity, a field, a hash of another length, prose. */
const RAW_SPARED = [
  'a { background: color-mix(in srgb, var(--meaning-alive) 45%, transparent); }',
  '<a className="hover:bg-[color-mix(in_oklch,var(--muted),var(--foreground)_5%)]">',
  '<a className="bg-transparent fill-[currentColor] text-[color:var(--x)]">',
  '  --xy-background-color: var(--md-sys-color-background);',
  '<a href="#runs">',
  '&#123;',
  'this.#cafe = 1;',
  'url(%23n)',
  'a #12345 and a #ff00ff00ff',
  'a { background-color: var(--bar-ink); }',
  'x.rgb(1, 2, 3)',
  '/** a #fff or rgb(0 0 0) in prose */',
  '// oklch(0.5 0 0)',
  '  // a #000 said in a comment',
  '/*\n * #000\n */',
  '/**\n * #fff\n * rgb(0 0 0)\n */',
];

test('REFUSED: a raw colour is found, where it is, in any form; a role, a mix of roles and prose that names one are not', () => {
  for (const [written, colour] of RAW_REFUSED)
    assert.deepEqual(rawAt(`ok\n${written}`), [{ colour, at: `2:${written.indexOf(colour) + 1}` }], written);
  for (const spared of RAW_SPARED) assert.deepEqual(rawAt(spared), [], spared);
  assert.deepEqual(rawAt("/**\n * #fff\n */\nconst a = '#000';"), [{ colour: '#000', at: '4:12' }]);
});

test('every raw family is needed: the rule built without one finds nothing of what that family alone refuses', () => {
  assert.deepEqual(Object.keys(RAW).sort(), [...new Set(RAW_REFUSED.map(([, , family]) => family))].sort());
  for (const name of Object.keys(RAW)) {
    const rest = Object.fromEntries(Object.entries(RAW).filter(([family]) => family !== name));
    for (const [written, , family] of RAW_REFUSED)
      assert.equal(rawAt(written, rest).length, family === name ? 0 : 1, `${written} without ${name}`);
  }
});

/** A board's root in a scratch repository, holding each of `files` by its path from that root. */
function boardOf(files: Record<string, string>) {
  const root = path.join(scratch('palette-'), 'apps', 'web');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
}

test('REFUSED: a raw colour in any file of src, a stylesheet of the package ui and a story included; a generated file and test/ stay out, a kept colour in its file alone', () => {
  const root = boardOf({
    'src/routeTree.gen.ts': '<a className="bg-[#fff]">\n',
    'src/components/ui/y.tsx': '<a className="bg-[#fff]">\n',
    'src/routes/z.css': 'a { color: rgb(0 0 0) }\n',
    '../../packages/ui/styles/more.css': 'a { color: #abc }\n',
    'src/components/look/A.stories.tsx': "<a style={{ color: '#000' }}>\n",
    'src/components/k.tsx': '<a className="bg-[#123]">\n',
    'src/components/ui/bubble.tsx': '<a className="bg-[#123]">\n<a className="bg-[#fff]">\n',
    'test/x.test.ts': "assert.equal(c, '#fff');\n",
    'src/lib/clean.ts': 'export const a = "bg-card";\n',
  });
  const kept = [{ file: 'src/components/ui/bubble.tsx', colour: '#123', why: 'a reason' }];
  assert.deepEqual(rawIn(root, kept), [
    '../../packages/ui/styles/more.css:1:12 (#abc)',
    'src/components/k.tsx:1:19 (#123)',
    'src/components/look/A.stories.tsx:1:21 (#000)',
    'src/components/ui/bubble.tsx:2:19 (#fff)',
    'src/components/ui/y.tsx:1:19 (#fff)',
    'src/routes/z.css:1:12 (rgb(0 0 0))',
  ]);
});

test('REFUSED: a raw colour kept with no reason, or that its file no longer writes', () => {
  const root = boardOf({ 'src/a.tsx': '<a className="bg-[#123]">\n' });
  const kept = { file: 'src/a.tsx', colour: '#123', why: 'a reason' };
  assert.deepEqual(idle(root, [kept]), []);
  assert.deepEqual(idle(root, [{ ...kept, why: ' ' }]), ['src/a.tsx (#123)']);
  assert.deepEqual(idle(root, [{ ...kept, colour: '#456' }]), ['src/a.tsx (#456)']);
  assert.deepEqual(idle(root, [{ ...kept, file: 'src/gone.tsx' }]), ['src/gone.tsx (#123)']);
  assert.deepEqual(idle(WEB), [], 'take the entry out of KEPT: its file no longer writes that colour');
});

test("the board's source writes no raw colour: a role of the theme, or a colour kept with its reason", () => {
  assert.deepEqual(
    rawIn(WEB),
    [],
    "give each a role of the theme (bg-surface-container-low, border-outline), a meaning's form of src/lib/meaning.ts, or paint for an SVG",
  );
});

test("REFUSED: a diff's tint of a third hue is named, the twelve of the board are green and rose", () => {
  const blue = { file: MEANINGS, colour: '#1f3a8a', why: DIFF };
  assert.deepEqual(thirdHue([blue]), [`${MEANINGS} (#1f3a8a, 225°)`]);
  assert.deepEqual(thirdHue([{ ...blue, why: MEANING }]), [], "a meaning's colour is the meanings test's, not a diff's");
  assert.equal(KEPT.filter((k) => k.why === DIFF).length, 12);
  assert.deepEqual(thirdHue(), []);
});

test("REFUSED: a for-and-against tint named outside the look's Diff and ForAgainst parts is named, the stylesheet and the parts spared", () => {
  const root = boardOf({
    [MEANINGS]: ':root { --diff-added: #0f2c1c; }\n',
    'src/components/look/Diff.tsx': '<a className="bg-diff-added text-diff-removed-mark">\n',
    'src/components/look/ForAgainst.tsx': '<a className="text-diff-added-mark">\n',
    'src/components/run/X.tsx': '<a className="bg-diff-added">\n',
    'src/lib/y.ts': "export const a = 'var(--diff-removed)';\n",
    'src/lib/clean.ts': "export const a = 'bg-card';\n",
  });
  assert.deepEqual(tintsOutside(root), ['src/components/run/X.tsx', 'src/lib/y.ts']);
});

test("a for-and-against tint is named in the stylesheet and the look's Diff and ForAgainst parts alone", () => {
  assert.deepEqual(
    tintsOutside(WEB),
    [],
    "draw it through the look's DiffLines, DiffCount or DiffBar (src/components/look/Diff.tsx), or its FenceCount or FigureMove (src/components/look/ForAgainst.tsx)",
  );
});
