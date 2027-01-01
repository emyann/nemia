/**
 * Both sides of an upgrade's conflict taken at once, as a person may ask where one side reworded the base's lines and the other kept them
 * and added around them: which side reworded them (`rewordedSide`, `contracts/both-sides.contract.ts`), and the text that composes, the
 * rewording in place of the base lines inside the side that kept them (`bothLines`). Never one side after the other, which would bring
 * back the lines one of them replaced; and never taken without a person's choice, since the two may contradict each other. Pure.
 */
import type { RewordedSide } from '../../../contracts/both-sides.contract.ts';

/** The three sides of a conflict over lines, each line with its own `\n`. */
type Sides = { readonly base: readonly string[]; readonly ours: readonly string[]; readonly theirs: readonly string[] };

/**
 * The side that reworded the base, where the other still holds the base's lines once; none where that is not certain.
 * @param base How many lines the base has.
 * @param ours The factory's side: its lines, and how many times it holds the base's.
 * @param theirs The template's side, counted the same way.
 */
export const rewordedSide: RewordedSide = (base, ours, theirs) => {
  if (base === 0) return undefined;
  if (ours.holds === 1 && theirs.holds === 0 && theirs.lines > 0) return 'theirs';
  if (theirs.holds === 1 && ours.holds === 0 && ours.lines > 0) return 'ours';
  return undefined;
};

/** Each place in `lines` where `run` stands whole, one line after the other. */
const placesOf = (run: readonly string[], lines: readonly string[]) =>
  lines.flatMap((_, at) => (run.length > 0 && run.every((line, i) => lines[at + i] === line) ? [at] : []));

/**
 * Both sides of a conflict as one text, or none where it is not offered: the side that reworded the base, and the other side with that
 * rewording in place of the base's lines. Every line of it ends in a newline, so what follows a rewording never joins its last line.
 */
export function bothLines({ base, ours, theirs }: Sides) {
  const held = { ours: placesOf(base, ours), theirs: placesOf(base, theirs) };
  const reworded = rewordedSide(
    base.length,
    { lines: ours.length, holds: held.ours.length },
    { lines: theirs.length, holds: held.theirs.length },
  );
  if (reworded === undefined) return undefined;
  const [rewording, kept, [at = 0]] = reworded === 'theirs' ? [theirs, ours, held.ours] : [ours, theirs, held.theirs];
  const lines = [...kept.slice(0, at), ...rewording, ...kept.slice(at + base.length)];
  return { reworded, text: lines.map((line) => (line.endsWith('\n') ? line : `${line}\n`)).join('') };
}
