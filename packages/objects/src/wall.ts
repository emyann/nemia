/**
 * What a machine that cannot wall its sessions lacks, as more than one answer says it: the commands that mend it (`WallFixes`), in the
 * wall's own read and in an upgrade's plan, and what an upgrade onto a template version that counts on the wall says there (`Unwalled`).
 */
import { Schema } from 'effect';

/** The commands that let the machine make a wall. */
export const WallFixes = Schema.Array(
  Schema.Struct({
    message: Schema.String.annotate({ description: 'What the command does.' }),
    command: Schema.String.annotate({ description: 'The command a person types on the machine.' }),
  }).annotate({ description: 'One command that mends the machine.' }),
);

/** What an upgrade says of a machine that cannot make the wall the version counts on; absent where nothing is to say. */
export const Unwalled = Schema.optionalKey(
  Schema.Struct({
    message: Schema.String.annotate({ description: 'What the machine lacks to make a wall.' }),
    fixes: WallFixes.annotate({ description: 'The commands that let the machine make a wall; empty where none would.' }),
  }).annotate({
    description:
      "A warning, which refuses nothing: the template version counts on the machine's wall and this machine cannot make one. Absent where it can, or where the upgrade neither crosses into a version that counts on it nor switches onto one from another template.",
  }),
);
