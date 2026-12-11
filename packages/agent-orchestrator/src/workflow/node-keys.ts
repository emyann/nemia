/**
 * Whether a node file's keys are the keys its kind takes (`nodeKeysRefusal`, proved by `contracts/node-keys.contract.ts`): read at load,
 * before any key's value is judged, so a node says what it is by `kind:` and never by the keys it happens to hold.
 */
import type { NodeKeysRefusal } from '../../contracts/node-keys.contract.ts';
import { NODE_KINDS } from '../step/step.ts';

/**
 * What a node file's keys come to against the table of what each kind takes.
 * @param table The keys each kind takes, by kind (`NODE_KIND_KEYS`).
 * @param kind The node's `kind:`, or undefined where its file says none.
 * @param keys The keys its file writes, in the file's order, `kind` among them.
 */
export const nodeKeysRefusal: NodeKeysRefusal = (table, kind, keys) => {
  if (kind === undefined) return { kind: 'unkinded' };
  const key = keys.find((k) => k !== 'kind' && !table[kind].includes(k));
  if (key === undefined) return { kind: 'takes' };
  return { kind: 'refused', key, takenBy: NODE_KINDS.filter((k) => table[k].includes(key)) };
};
