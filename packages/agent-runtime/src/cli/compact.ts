/** What `ae compact` is asked, and the lines it prints of what `Engine.compact` answers. */
import type { CompactReport } from '../index.ts';

/**
 * What `ae compact` is asked, off the arguments after it: `{ yes }`, given `--yes`. Refuses, with exit code 2, any other argument.
 * @param rest The arguments after `compact`.
 */
export const compactAsked = (rest: readonly string[]) => {
  const other = rest.filter((a) => a !== '--yes');
  if (other.length)
    throw Object.assign(new Error(`compact: takes \`--yes\` to reduce, or nothing to count; it was handed ${other.join(' ')}.`), {
      exitCode: 2,
    });
  return { yes: rest.length > 0 };
};

/**
 * The lines `ae compact` prints for `report`: per harness, its files of output and their bytes before and after, and each left with why.
 * @param report What `Engine.compact` answered.
 */
export const compactLines = (report: CompactReport) => {
  const done = report.compacted ? 'reduced' : 'to reduce: `ae compact --yes` reduces them';
  const lines = Object.entries(report.harnesses).flatMap(([harness, h]) => [
    `${harness}: ${h.captures} file(s) of output, ${h.compacted} ${done}; ${h.before} bytes before, ${h.after} after`,
    ...h.left.map((l) => `  left ${l.name}: ${l.why}`),
  ]);
  return lines.length ? lines : ["no harness keeps its sessions' output on this disk: nothing to compact"];
};
