/**
 * The board's motion rule (`DESIGN.md`, *Motion*) as far as the source text says it. The look's times in Motion's units (`MOTION`,
 * `src/lib/motion.ts`) are a copy of `look/moving.css`'s and the theme's, and one that drifts is refused; the theme's duration scale runs
 * from short to long. Over every file of `src` outside the kit, a move longer than 350 ms with its delay, and anything that repeats, is
 * refused, but the signs of work under way `REPEATS` names, each with why; one that no longer matches its file is refused too.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOTION } from '../src/lib/motion.ts';

const WEB = path.join(import.meta.dirname, '..');
const THEME = fs.readFileSync(path.join(WEB, 'theme', 'theme.v4.css'), 'utf8');
const LOOK = fs.readFileSync(path.join(WEB, 'src', 'components', 'look', 'moving.css'), 'utf8');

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
  /\brepeat: Infinity\b/g,
  /(?<=['" :])shimmer(?=['" ])/g,
  /blobatar\/motion\.css/g,
];

/** Each breach of the rule in `source`, the text of `file`. */
const breaches = (file: string, source: string) => [
  ...(file.endsWith('.css') ? inStyles(source) : []),
  ...WRITTEN.flatMap((rule) => [...source.matchAll(rule)].map(([found]) => found)),
  ...[...source.matchAll(/\bduration-(?:\[(\d*\.?\d+)(ms|s)\]|(\d+)\b)/g)]
    .filter(([, value, unit, plain]) => Number(plain ?? value) * (unit === 's' ? 1000 : 1) > LONGEST)
    .map(([found]) => found),
];

/** Every source of the board outside the kit and the stories, by its path from `src`, with its text. */
const sources = () =>
  fs
    .globSync('**/*.{ts,tsx,css}', { cwd: path.join(WEB, 'src') })
    .filter((file) => !file.startsWith('components/ui/ds/') && !file.endsWith('.stories.tsx'))
    .map((file) => ({ file, source: fs.readFileSync(path.join(WEB, 'src', file), 'utf8') }));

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

  test('nothing of the board does, but what REPEATS names, and each of those is still there', () => {
    const found = sources().flatMap(({ file, source }) => breaches(file, source).map((match) => `${file}: ${match}`));
    assert.deepEqual([...new Set(found)].sort(), REPEATS.map(({ file, match }) => `${file}: ${match}`).sort());
  });
});
