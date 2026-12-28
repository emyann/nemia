/**
 * A value as the JSON a person writes: what fits on a line stays on it, and the rest is opened a key a line, so a view is as short on the
 * page as in its author's file. Pure.
 */

/** The longest line, its indent included. */
const WIDTH = 76;

/** The JSON of `value` on one line, spaced as a person spaces it. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its own type cannot be inferred
const flatOf = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(flatOf).join(', ')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const held = Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${flatOf(one)}`);
  return held.length === 0 ? '{}' : `{ ${held.join(', ')} }`;
};

/**
 * The JSON of `value`.
 * @param value The value.
 * @param indent How far the line it stands on is indented.
 * @param before How much of that line its key takes.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its own type cannot be inferred
export const jsonOf = (value: unknown, indent = 0, before = 0): string => {
  const flat = flatOf(value);
  if (typeof value !== 'object' || value === null || indent + before + flat.length < WIDTH) return flat;
  const pad = ' '.repeat(indent + 2);
  const lines = Array.isArray(value)
    ? value.map((item) => jsonOf(item, indent + 2))
    : Object.entries(value).map(([key, held]) => {
        const named = `${JSON.stringify(key)}: `;
        return `${named}${jsonOf(held, indent + 2, named.length)}`;
      });
  const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
  return `${open}\n${lines.map((line) => `${pad}${line}`).join(',\n')}\n${' '.repeat(indent)}${close}`;
};
