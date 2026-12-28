/**
 * The board's motion rule (`DESIGN.md`, *Motion*) as far as the source text says it. The look's times in Motion's units (`MOTION`,
 * `ui/facts/motion`) are a copy of `ui`'s `moving.css`'s and the theme's, and one that drifts is refused; the theme's duration scale runs
 * from short to long, and one curve of it bounces, the kit's for its small parts. Over every file of `src` and each stylesheet the
 * package `ui` writes, a move longer than 350 ms with its delay, and anything that repeats, is refused, written in a stylesheet, in a
 * class or in script (`element.animate`, Motion's `transition`), but the signs of work under way `REPEATS` names, each with why; one that
 * no longer matches its file is refused too. And no row of the kit is given to `Moving` as it is, since both would animate it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isIdentifier, isJsxAttribute, isJsxExpression, isJsxOpeningElement, isJsxSelfClosingElement } from 'tsrs/ast';
import type { Node } from 'tsrs/ast';
import { parsed } from 'test-kit/compiler';
import { scratch } from 'test-kit/scratch';
import { MOTION } from 'ui/facts/motion';
import { boardSources } from './ours.ts';

const WEB = path.join(import.meta.dirname, '..');
const THEME = fs.readFileSync(path.join(WEB, '..', '..', 'packages', 'ui', 'theme', 'theme.v4.css'), 'utf8');
const LOOK = fs.readFileSync(path.join(WEB, '..', '..', 'packages', 'ui', 'styles', 'moving.css'), 'utf8');

/** The value a custom property `name` holds in `css`, or undefined where it is not declared. */
const declared = (css: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim();

/** The tokens' differences from the look's times in `look` and the theme's in `theme`, each named; none where `MOTION` is their copy. */
const drift = (look: string, theme: string) => {
  const ms = (time: { duration: number }) => `${Math.round(time.duration * 1000)}ms`;
  const curve = (time: { ease: readonly number[] }) => `cubic-bezier(${time.ease.join(', ')})`;
  const accelerate = declared(theme, '--md-sys-motion-easing-standard-accelerate');
  const decelerate = declared(theme, '--md-sys-motion-easing-standard-decelerate');
  const held = {
    go: [declared(look, '--look-go'), accelerate],
    come: [declared(look, '--look-come'), decelerate],
    page: [declared(theme, '--md3-duration-short-4'), decelerate],
  };
  return (['go', 'come', 'page'] as const).filter((name) => held[name][0] !== ms(MOTION[name]) || held[name][1] !== curve(MOTION[name]));
};

/** The longest a move may take with its delay, in milliseconds. */
const LONGEST = 350;

/** What repeats on the board to say that something is under way, by its file and what matches there, and why it may. */
const REPEATS = [
  { file: 'components/look/pulse.css', match: 'step-pulse 2.4s', why: "the ring of a graph's step at work; still under reduced motion" },
  { file: 'components/look/pulse.css', match: 'step-pulse infinite', why: 'the same ring' },
  { file: 'components/look/Trace.tsx', match: 'shimmer', why: "a conversation's running line; still under reduced motion" },
  { file: 'styles.css', match: 'blobatar/motion.css', why: "an agent's face, whose motion is its library's own" },
];

/** A time written in `text`, in milliseconds, a variable of the look's or the theme's read; 0 for a variable neither declares. */
const timesIn = (text: string) =>
  [...text.matchAll(/(?<![\w-])(\d*\.?\d+)(ms|s)\b|var\((--[\w-]+)\)/g)].map(([, number, unit, name]) => {
    const value = name === undefined ? `${number}${unit}` : (declared(LOOK, name) ?? declared(THEME, name) ?? '');
    const time = /^(\d*\.?\d+)(ms|s)$/.exec(value);
    return time ? Number(time[1]) * (time[2] === 's' ? 1000 : 1) : 0;
  });

/** Each move of a stylesheet's `css` that repeats, or runs past `LONGEST` with its delay, by its name and what is wrong with it. */
const inStyles = (css: string) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?<![\w-])(?:animation|transition)(?:-duration|-delay)?:\s*([^;}]+)/g)].flatMap(
    ([, value]) =>
      value.split(/,(?![^(]*\))/).flatMap((move) => {
        const name = move.trim().split(/\s+/)[0];
        const long = timesIn(move).reduce((sum, time) => sum + time, 0);
        return [...(long > LONGEST ? [`${name} ${long / 1000}s`] : []), ...(/\binfinite\b/.test(move) ? [`${name} infinite`] : [])];
      }),
  );

/** What a source of the board may not write, by what it writes. */
const WRITTEN = [
  /\banimate-(?:pulse|spin|bounce|ping)\b/g,
  /(?<=['" :])duration-(?:medium-4|(?:extra-)?long-\d)\b/g,
  /\[animation:[^\]]*infinite[^\]]*\]|\banimate-\[[^\]]*infinite[^\]]*\]/g,
  /\b(?:repeat|iterations): Infinity\b/g,
  /(?<=['" :])shimmer(?=['" ])/g,
  /blobatar\/motion\.css/g,
];

/** What `source` holds from the bracket at `open` to the one that closes it, both left out, cut at its own commas. */
const partsAt = (source: string, open: number) => {
  const parts = [''];
  let depth = 0;
  let quote = '';
  for (let at = open; at < source.length; at += 1) {
    const char = source[at];
    if (quote !== '') quote = char === quote && source[at - 1] !== '\\' ? '' : quote;
    else if (/['"`]/.test(char)) quote = char;
    else if (/[([{]/.test(char)) depth += 1;
    else if (/[)\]}]/.test(char)) depth -= 1;
    if (depth === 0) break;
    if (at === open) continue;
    if (char === ',' && depth === 1 && quote === '') parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim());
};

/** The numbers the board's sources name, by their name: `const TRAVEL_MS = 300`. */
const numbersIn = (source: string) =>
  Object.fromEntries([...source.matchAll(/\bconst (\w+) = (\d*\.?\d+);/g)].map(([, name, number]) => [name, Number(number)]));

/**
 * What is wrong with the timing `text` a move is given in script, its times worth `unit` milliseconds each: it is too long with its
 * delay, it repeats, or a time of it is neither a number nor the name of one in `named`, so nothing here can hold it to the limit.
 */
const inTiming = (move: string, text: string, unit: number, named: Record<string, number>) => {
  const fields = text.startsWith('{')
    ? [...text.matchAll(/(?<![\w.$])(duration|delay|endDelay|iterations|repeat)\b(?:\s*:\s*([^,}]+))?/g)]
    : [['', 'duration', text]];
  const read = fields.map(([, name, value = name]) => ({ name, value: value.trim(), is: named[value.trim()] ?? Number(value) }));
  const unread = read.filter(({ value, is }) => Number.isNaN(is) && value !== 'Infinity');
  const longest = (name: string) => Math.max(0, ...read.filter((one) => one.name === name && Number.isFinite(one.is)).map(({ is }) => is));
  const long = Math.round((longest('duration') + longest('delay') + longest('endDelay')) * unit);
  return [
    ...(long > LONGEST ? [`${move} ${long / 1000}s`] : []),
    ...(longest('iterations') > 1 || longest('repeat') > 0 ? [`${move} repeats`] : []),
    ...unread.map(({ value }) => `${move} ${value} unread`),
  ];
};

/** Each breach among the moves `source` writes in script: the browser's `animate`, Motion's `transition`, and a style's own. */
const inScript = (source: string, named: Record<string, number>) => [
  ...[...source.matchAll(/\.animate\(/g)].flatMap((call) => {
    const timing = partsAt(source, call.index + call[0].length - 1)[1];
    return timing ? inTiming('animate', timing, 1, named) : [];
  }),
  ...[...source.matchAll(/\btransition(?:=\{|:)\s*\{/g)].flatMap((one) =>
    inTiming('transition', `{${partsAt(source, one.index + one[0].length - 1).join(',')}}`, 1000, named),
  ),
  ...[...source.matchAll(/\b(animation|transition)(Duration|Delay)?:\s*(['"`])(.*?)\3/g)].flatMap(([, name, , , value]) =>
    inStyles(`${name}: ${value}`),
  ),
];

/** Each breach of the rule in `source`, the text of `file`; `named` holds the numbers other files name. */
const breaches = (file: string, source: string, named: Record<string, number> = {}) => [
  ...(file.endsWith('.css') ? inStyles(source) : inScript(source, { ...named, ...numbersIn(source) })),
  ...WRITTEN.flatMap((rule) => [...source.matchAll(rule)].map(([found]) => found)),
  ...[...source.matchAll(/\bduration-(?:\[(\d*\.?\d+)(ms|s)\]|(\d+)\b)/g)]
    .filter(([, value, unit, plain]) => Number(plain ?? value) * (unit === 's' ? 1000 : 1) > LONGEST)
    .map(([found]) => found),
];

/**
 * Every source the board draws with, `ui`'s stylesheets among them, by its path from `src`, with its text.
 * @param root The board's root, the real one or a scratch copy.
 */
const sources = (root = WEB) =>
  boardSources(root).map((file) => ({ file: path.posix.relative('src', file), source: fs.readFileSync(path.join(root, file), 'utf8') }));

/** Each easing of `css` that goes past its end or back before its start on the way, a bounce, by its name. */
const overshoots = (css: string) =>
  [...css.matchAll(/--md-sys-motion-easing-([\w-]+):\s*cubic-bezier\(([^)]+)\)/g)].flatMap(([, name, curve]) => {
    const [, first, , second] = curve.split(',').map(Number);
    return [first, second].every((y) => y >= 0 && y <= 1) ? [] : [name];
  });

/** The kit's rows that are Motion elements of their own, unless `render` draws them as another. */
const KIT_ROWS = ['Row', 'GridListItem', 'TreeItem'];

/** Each kit row `source` hands to a part by `as` with no `render` beside it, by its name: two Motion elements on one node. */
const doubled = (source: string) => {
  const found: string[] = [];
  const open: Node[] = [parsed('x.tsx', source)];
  for (let at = open.pop(); at; at = open.pop()) {
    if (isJsxOpeningElement(at) || isJsxSelfClosingElement(at)) {
      const given = at.attributes.properties.filter(isJsxAttribute).map(({ name, initializer }) => ({
        name: name.getText(),
        is:
          initializer && isJsxExpression(initializer) && initializer.expression && isIdentifier(initializer.expression)
            ? initializer.expression.text
            : '',
      }));
      const as = given.find(({ name }) => name === 'as')?.is ?? '';
      if (KIT_ROWS.includes(as) && !given.some(({ name }) => name === 'render')) found.push(as);
    }
    at.forEachChild((child) => {
      open.push(child);
    });
  }
  return found;
};

const STEPS = ['short', 'medium', 'long', 'extra-long'].flatMap((size) => [1, 2, 3, 4].map((n) => `--md3-duration-${size}-${n}`));

/** Each step of `css`'s duration scale that runs longer than the step after it, named `<step> > <next>`. */
const disorder = (css: string) => {
  const steps = STEPS.flatMap((name) => {
    const value = declared(css, name);
    return value === undefined ? [] : [{ name, ms: Number.parseFloat(value) }];
  });
  return steps.slice(1).flatMap((next, i) => (steps[i].ms > next.ms ? [`${steps[i].name} > ${next.name}`] : []));
};

describe("the look's motion tokens", () => {
  test('REFUSED: a look or a theme with another time', () => {
    assert.deepEqual(drift(LOOK.replace('--look-come: 180ms', '--look-come: 200ms'), THEME), ['come']);
    assert.deepEqual(drift(LOOK, THEME.replace('--md3-duration-short-4: 200ms', '--md3-duration-short-4: 110ms')), ['page']);
  });

  test("MOTION is the look's and the theme's", () => {
    assert.deepEqual(drift(LOOK, THEME), []);
  });

  test('a step that runs longer than the next is refused', () => {
    const css = ':root { --md3-duration-short-2: 100ms; --md3-duration-short-3: 150ms; --md3-duration-short-4: 110ms; }';
    assert.deepEqual(disorder(css), ['--md3-duration-short-3 > --md3-duration-short-4']);
  });

  test("the theme's durations run from short to long", () => {
    const css = THEME;
    assert.ok(STEPS.filter((name) => declared(css, name) !== undefined).length >= 12, 'the theme declares the scale');
    assert.deepEqual(disorder(css), []);
  });
});

describe('one curve of the theme bounces', () => {
  test('REFUSED: a curve that goes past its end, or back before its start', () => {
    const css = (curve: string) => `:root { --md-sys-motion-easing-standard: cubic-bezier(${curve}); }`;
    assert.deepEqual(overshoots(css('0.34, 1.45, 0.5, 1')), ['standard']);
    assert.deepEqual(overshoots(css('0.3, -0.2, 0.5, 1')), ['standard']);
    assert.deepEqual(overshoots(css('0.2, 0, 0, 1')), []);
  });

  test("it is the kit's for its small parts, and no other", () => {
    assert.deepEqual(overshoots(THEME), ['expressive-fast-spatial']);
  });
});

describe('a row is moved once', () => {
  test('REFUSED: a row of the kit given to Moving with no render', () => {
    assert.deepEqual(doubled('const a = <Moving as={Row} moved="row">x</Moving>;'), ['Row']);
    assert.deepEqual(doubled('const a = <Moving as={TreeItem} moved="row" />;'), ['TreeItem']);
    assert.deepEqual(doubled('const a = <Moving as={Row} render={(row) => <tr {...row} />} moved="row" />;'), []);
    assert.deepEqual(doubled('const a = <Moving as="li" moved="row" />;'), []);
  });

  test("none of the board's is: draw it by render, as InboxRow does, or its leaving fade is cut short in some presses", () => {
    const all = sources().filter(({ file }) => file.endsWith('.tsx'));
    assert.deepEqual(
      all.flatMap(({ file, source }) => doubled(source).map((row) => `${file}: ${row}`)),
      [],
    );
  });
});

describe('what may not move', () => {
  test('REFUSED: a move past 350 ms, and anything that repeats, in a stylesheet or in a class', () => {
    const css = (rule: string) => breaches('a.css', `.a { ${rule}; }`);
    assert.deepEqual(css('animation: a 300ms ease 100ms'), ['a 0.4s'], 'its delay counts');
    assert.deepEqual(css('transition: top var(--md3-duration-medium-4) linear'), ['top 0.4s'], "a name of the theme's is read");
    assert.deepEqual(css('animation: a 200ms infinite'), ['a infinite']);
    assert.deepEqual(css('transition: top var(--look-come), left 0.35s cubic-bezier(0, 0, 0, 1)'), []);
    for (const written of [
      'animate-pulse',
      'animate-spin',
      'animate-bounce',
      'animate-ping',
      'duration-long-1',
      'duration-[2s]',
      'duration-500',
    ])
      assert.deepEqual(breaches('A.tsx', `<i className="size-2 ${written}" />`), [written]);
    assert.deepEqual(breaches('A.tsx', '<i className="duration-medium-3 duration-200 duration-[350ms]" />'), []);
  });

  test('REFUSED: the same written in script, and a time there that cannot be read', () => {
    for (const [written, wrong] of [
      ['el.animate([{ opacity: 0 }, { opacity: 1 }], 500)', 'animate 0.5s'],
      ['el.animate(frames, { duration: 500, easing })', 'animate 0.5s'],
      ['el.animate(frames, { duration: 300, delay: 100 })', 'animate 0.4s'],
      ['const SLOW_MS = 400;\nel.animate(frames(a, b), SLOW_MS)', 'animate 0.4s'],
      ['el.animate(frames, { duration: 200, iterations: 2 })', 'animate repeats'],
      ['el.animate(frames, { duration: 200, iterations: Infinity })', 'iterations: Infinity'],
      ['el.animate(frames, { duration, easing })', 'animate duration unread'],
      ['el.animate(frames, SOME_TIMING)', 'animate SOME_TIMING unread'],
      ['<m.i transition={{ duration: 0.6 }} />', 'transition 0.6s'],
      ['<m.i transition={{ opacity: { duration: 0.2, delay: 0.2 } }} />', 'transition 0.4s'],
      ['const to = { x: 0, transition: { duration: 0.2, repeat: 1 } }', 'transition repeats'],
      ["<i style={{ transition: 'opacity 500ms linear' }} />", 'opacity 0.5s'],
    ])
      assert.deepEqual(breaches('A.tsx', written), [wrong], written);
    for (const written of [
      'el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing })',
      'el.animate(frames)',
      '<m.i transition={{ duration: 0.18, ease: [0, 0, 0, 1] }} animate={{ x: 500 }} />',
      'const run = { duration: 90000 }',
    ])
      assert.deepEqual(breaches('A.tsx', written), [], written);
  });

  test("REFUSED: a long move in a stylesheet of the package ui, read with the board's own", () => {
    const root = path.join(scratch('motion-'), 'apps', 'web');
    const planted = { 'src/a.ts': 'export const a = 1;\n', '../../packages/ui/styles/more.css': '.a { animation: a 500ms; }\n' };
    for (const [file, text] of Object.entries(planted)) {
      fs.mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), text);
    }
    assert.deepEqual(
      sources(root).flatMap(({ file, source }) => breaches(file, source).map((found) => `${file}: ${found}`)),
      ['../../../packages/ui/styles/more.css: a 0.5s'],
    );
  });

  test('nothing of the board does, but what REPEATS names, and each of those is still there', () => {
    const all = sources().filter(({ file }) => !file.endsWith('.stories.tsx'));
    const named = Object.assign({}, ...all.map(({ source }) => numbersIn(source)));
    const found = all.flatMap(({ file, source }) => breaches(file, source, named).map((match) => `${file}: ${match}`));
    assert.deepEqual([...new Set(found)].sort(), REPEATS.map(({ file, match }) => `${file}: ${match}`).sort());
  });
});
