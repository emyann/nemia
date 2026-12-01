/**
 * The table admission reads: the command table, the general writers `apply` and `delete`, which the client types, and the reads of a
 * run's record and step.
 */
import { TABLE } from '../command/commands.verb.ts';
import { CLI_VERBS } from '../command/command.ts';

/** The verbs of the client that read a run, beside the general writers: `record` and `step`, each taking the run's id. */
const RUN_READS: readonly string[] = ['record', 'step'];

/**
 * The commands of the table, the client's `apply` and `delete`, and its `record` and `step`, whose words name the runs and factories a
 * shell line acts on.
 */
export const ADMISSION_TABLE = [
  ...TABLE,
  ...CLI_VERBS.filter((v) => v.general === 'apply' || v.general === 'delete' || RUN_READS.includes(v.name)),
];
