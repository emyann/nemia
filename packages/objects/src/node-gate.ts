/** A step's `gate:` as the workflow's objects serve it and take it (`NodeGate`). A schema alone. */
import { Schema } from 'effect';
import { GATE_FILE_CHANGES } from './words.ts';

/**
 * A step's `gate:`, as written: `true`, answered by whoever may approve a run's step; or a map of one of these at least: `role`, answered
 * only by who holds the role, by a rule on `gates/answer` (`GATE_RESOURCES`) that names it; and `files`, which holds the run only while a
 * file its branch changed is still to be accepted.
 */
export const NodeGate = Schema.Union([
  Schema.Literal(true),
  Schema.Struct({
    role: Schema.optionalKey(
      Schema.String.annotate({
        description: 'The role whose holders alone answer the gate: the name a rule on gates/answer carries in its resourceNames.',
      }),
    ),
    files: Schema.optionalKey(
      Schema.Struct({
        paths: Schema.Array(Schema.String).annotate({
          description: 'The path globs, from the root of the repository, of the files the gate asks about; none asks about no file.',
        }),
        changes: Schema.Array(Schema.Literals(GATE_FILE_CHANGES)).annotate({
          description: 'Which changes of those files need a yes: modified, removed, added. A renamed file is one removed and one added.',
        }),
      }).annotate({
        description:
          "The files that need a yes each: the gate holds only while the run's branch changes one that nobody accepted at its present content.",
      }),
    ),
  }),
]);
