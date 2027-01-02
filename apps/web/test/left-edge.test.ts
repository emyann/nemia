/**
 * Every page starts at the left edge of the frame: a span sets how wide its content may grow, never where it starts, and no page centres
 * a block of its own. So `judge` refuses, in `src` outside the vendored folders and the stories, an automatic margin on both sides
 * (`mx-auto`, `m-auto`) and a box as tall as the window that centres what it holds, but those `KEPT` with their reason; a kept entry
 * whose file no longer holds it is refused as stale. And a route that names a frame names one of the three spans. Where the drawn
 * content of each route starts is measured on the running board (`test/e2e/pages/208-left-edge.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WEB = path.join(import.meta.dirname, '..');
const SRC = path.join(WEB, 'src');

/** What the rule does not read: the vendored folders, kept as shipped, and the stories, which are no page. */
const LEFT_OUT = [/^src\/components\/ui\//, /^src\/components\/ai-elements\//, /\.stories\.tsx$/];

/** The spans a route may name in its `staticData.frame`. */
const SPANS = ['wide', 'reading', 'bleed'];

/** A centring kept, by its file (from `apps/web`) and what `centringIn` finds there, with why it is no page's block. */
interface Kept {
  readonly file: string;
  readonly found: string;
  readonly why: string;
}

const KEPT: readonly Kept[] = [
  { file: 'src/components/frame/Sidebar.tsx', found: 'mx-auto', why: "The folded sidebar's marks, in the middle of its narrow strip." },
  {
    file: 'src/components/run/RunsGraphCanvas.tsx',
    found: 'mx-auto',
    why: "A line that floats over the graph's canvas, over what is drawn and not beside it.",
  },
  {
    file: 'src/components/frame/TokenPage.tsx',
    found: 'flex min-h-svh items-center justify-center p-6',
    why: 'The sign-in page stands outside the frame, with no head and no edge to start at; its look is not settled.',
  },
];

/** A box as tall as the window, or as the window less the frame's heights. */
const TALL = /(?:^|\s)(?:\S+:)?(?:min-)?h-(?:svh|dvh|screen|\[[^\]]*100[sd]?vh)/;

/** What puts the content of a box in its middle. */
const CENTRES = /(?:^|\s)(?:\S+:)?(?:items-center|justify-center|place-items-center|place-content-center|content-center)(?=\s|$)/;

/**
 * The centring a text holds, each thing once: an automatic margin on both sides, by its utility, and a class string that makes a box as
 * tall as the window and centres what it holds, whole.
 */
function centringIn(text: string) {
  const found = new Set<string>();
  for (const line of text.split('\n')) {
    for (const string of line.split(/["'`]/)) {
      for (const [, margin = ''] of string.matchAll(/(?:^|[\s:])(mx?-auto)(?=\s|$)/g)) found.add(margin);
      if (TALL.test(string) && CENTRES.test(string)) found.add(string.trim());
    }
  }
  return [...found];
}

/** What the rule refuses in the files given (path from `apps/web` to text): one line each, saying what to do instead. */
function judge(files: ReadonlyMap<string, string>, kept: readonly Kept[]) {
  const refused: string[] = [];
  for (const [file, text] of files) {
    for (const found of centringIn(text)) {
      if (kept.some((k) => k.file === file && k.found === found)) continue;
      refused.push(
        `${file}: '${found}' centres a block; start it at the frame's left edge and cap it by a maximum width alone, or add it to KEPT in apps/web/test/left-edge.test.ts with why it is no page's block`,
      );
    }
    if (file.startsWith('src/routes/')) {
      for (const [, span = ''] of text.matchAll(/\bframe: '([^']*)'/g)) {
        if (!SPANS.includes(span)) refused.push(`${file}: the frame '${span}' is no span; name one of ${SPANS.join(', ')}`);
      }
    }
  }
  for (const k of kept) {
    if (!centringIn(files.get(k.file) ?? '').includes(k.found)) {
      refused.push(`${k.file}: KEPT names '${k.found}', which the file no longer holds; take the entry out of KEPT`);
    }
  }
  return refused;
}

/** Every `.ts` and `.tsx` of `src` the rule reads, by its path from `apps/web`. */
function sources() {
  const files = new Map<string, string>();
  for (const entry of fs.readdirSync(SRC, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue;
    const file = path.relative(WEB, path.join(entry.parentPath, entry.name)).split(path.sep).join('/');
    if (LEFT_OUT.some((out) => out.test(file))) continue;
    files.set(file, fs.readFileSync(path.join(WEB, file), 'utf8'));
  }
  return files;
}

test('no page of the board centres a block but those kept, and each route names a span', () => {
  const files = sources();
  assert.ok([...files.keys()].filter((file) => file.startsWith('src/routes/')).length > 40, 'the routes are read');
  assert.deepEqual(judge(files, KEPT), []);
});

test('REFUSED: a page that centres its measure, or a card in the window', () => {
  for (const text of [
    "span === 'reading' ? 'mx-auto w-full max-w-(--frame-measure) ' : ''",
    '<div className="@3xl/page:mx-auto max-w-xl" />',
    '<div className="m-auto" />',
    '<div className="flex h-[calc(100svh-var(--frame-top)-var(--frame-lines)-var(--frame-foot))] items-center justify-center p-6">',
    '<div className="grid min-h-screen place-items-center">',
  ])
    assert.equal(judge(new Map([['src/routes/x.tsx', text]]), []).length, 1, text);
});

test('a margin on one side, a tall box that centres nothing and a centred glyph are no centred block', () => {
  for (const text of [
    '<span className="ml-auto" />',
    '<div className="flex h-svh w-full flex-col" />',
    '<i className="grid size-7 place-items-center" />',
  ])
    assert.deepEqual(judge(new Map([['src/routes/x.tsx', text]]), []), [], text);
});

test('REFUSED: a route whose frame is no span', () => {
  assert.equal(judge(new Map([['src/routes/x.tsx', "staticData: { frame: 'centred' }"]]), []).length, 1);
});

test('REFUSED: a kept entry whose centring has left its file', () => {
  assert.equal(judge(new Map(), [{ file: 'src/routes/x.tsx', found: 'mx-auto', why: 'a planted entry' }]).length, 1);
});
