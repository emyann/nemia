/**
 * The calls no role granted, counted: the records of the Ungranted door grouped by subject, place and call, most first, then by their
 * words (`ungrantedGroupsOf`, `ungrantedRowsOf`). Read by the list of `UngrantedCall` objects and by a factory's access switch. Pure.
 */
import type { UngrantedRecord } from './ungranted.model.ts';

/**
 * One kind of call no role granted, counted: who made it (what its token was minted for and its name), where (its factory, and the
 * workflow and step of its run, null outside a run), the request in a rule's words, and how many distinct calls of it were recorded.
 */
export type UngrantedRow = {
  subject: { kind: 'Agent' | 'Step' | 'Program'; name: string };
  factory: string | null;
  workflow: string | null;
  step: string | null;
  request: {
    verb: UngrantedRecord['request']['verb'];
    resource: string;
    subresource: string | null;
    factory: string | null;
    command: string | null;
  };
  count: number;
};

/** A row, with the first and the last time one of its calls was recorded. */
export type UngrantedGroup = { readonly row: UngrantedRow; readonly firstAt: string; readonly lastAt: string };

const SUBJECT_KINDS = { agent: 'Agent', step: 'Step', program: 'Program' } as const;

/** A row's verb and resource in words, `get runs` or `create runs/retry`: what rows of one count are sorted by. */
const wordsOf = (row: UngrantedRow) =>
  `${row.request.verb} ${row.request.resource}${row.request.subresource === null ? '' : `/${row.request.subresource}`}`;

/**
 * The rows of `records` with the first and last time each was recorded: counted by subject, place and call, most first, then by their
 * words.
 * @param records The records kept of calls no role granted.
 */
export function ungrantedGroupsOf(records: readonly UngrantedRecord[]) {
  const groups = new Map<string, { row: UngrantedRow; firstAt: string; lastAt: string }>();
  for (const r of records) {
    const q = r.request;
    const row: UngrantedRow = {
      subject: { kind: SUBJECT_KINDS[r.subject.holds], name: r.subject.name },
      factory: r.factory,
      workflow: r.workflow,
      step: r.step,
      request: { verb: q.verb, resource: q.resource, subresource: q.subresource, factory: q.factory, command: q.command },
      count: 0,
    };
    const key = JSON.stringify([row.subject, row.factory, row.workflow, row.step, row.request]);
    const kept = groups.get(key) ?? { row, firstAt: r.at, lastAt: r.at };
    kept.row.count += 1;
    if (r.at < kept.firstAt) kept.firstAt = r.at;
    if (r.at > kept.lastAt) kept.lastAt = r.at;
    groups.set(key, kept);
  }
  return [...groups.values()].sort(
    (a, b) => b.row.count - a.row.count || wordsOf(a.row).localeCompare(wordsOf(b.row)),
  ) satisfies UngrantedGroup[];
}

/**
 * The calls no role granted in `records`, counted by subject, place and call, most first, then by their words.
 * @param records The records kept of calls no role granted.
 */
export const ungrantedRowsOf = (records: readonly UngrantedRecord[]) => ungrantedGroupsOf(records).map((group) => group.row);
