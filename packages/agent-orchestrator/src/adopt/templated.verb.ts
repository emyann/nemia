/**
 * The verbs of `nemia factory <verb>` that put a template onto a factory, in the order `nemia`'s help lists them: take a hand-made one over
 * by it (`adopt`), upgrade one, and resolve an upgrade's conflict. A factory is made from a template by `factory add --template`, and
 * `adopt` and `upgrade` preview themselves under `--dry-run`.
 */
import { tableEntry, type Served } from '../command/entry.verb.ts';
import { FACTORY_RESOLVE, FACTORY_UPGRADE } from '../factory/upgrade/upgrade.verb.ts';
import { FACTORY_ADOPT } from './adopt.verb.ts';

/** `nemia factory <verb>`'s template verbs, in help order. */
export const TEMPLATED_FACTORY_VERBS: readonly Served[] = [
  tableEntry(FACTORY_ADOPT),
  tableEntry(FACTORY_UPGRADE),
  tableEntry(FACTORY_RESOLVE),
];
