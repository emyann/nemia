/** The table admission reads: the command table, and the general writers `apply` and `delete`, which the client types. */
import { TABLE } from '../command/commands.verb.ts';
import { CLI_VERBS } from '../command/command.ts';

/** The commands of the table and the client's `apply` and `delete`, whose words name the runs and factories a shell line acts on. */
export const ADMISSION_TABLE = [...TABLE, ...CLI_VERBS.filter((v) => v.general === 'apply' || v.general === 'delete')];
