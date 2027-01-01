/** A step's `gate:` as the workflow's objects serve it and take it (`NodeGate`). A schema alone. */
import { Schema } from 'effect';
import { GATE_FILE_CHANGES } from './words.ts';

/**
 * A step's `gate:`, as written: `true`, answered by whoever may approve a run's step; or a map of one of these at least: `role`, answered
 * only by who holds the role, by a rule on `gates/answer` (`GATE_RESOURCES`) that names it; and `files`, which holds the run only while a
 * file its branch changed is still owed a yes. `paths`, `changes` and `added`, the globs under which an added file needs one whatever
 * `changes` says, are each a list, or one text split on spaces as a file may write it; a setting's expression in any is kept as written,
 * for the load to fill, and the orchestrator's reader judges the words of a text.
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
        paths: Schema.Union([Schema.Array(Schema.String), Schema.String]).annotate({
          description:
            'The path globs, from the root of the repository, of the files the gate asks about: a list, or one text split on spaces; none asks about no file.',
        }),
        changes: Schema.Union([
          Schema.Array(Schema.Union([Schema.Literals(GATE_FILE_CHANGES), Schema.String.check(Schema.isPattern(/\$\{\{/))])),
          Schema.String,
        ]).annotate({
          description:
            "Which changes of those files need a yes: modified, removed, added; a list, or one text split on spaces, where a setting's expression may stand for a word. A renamed file is one removed and one added.",
        }),
        added: Schema.optionalKey(
          Schema.Union([Schema.Array(Schema.String), Schema.String]).annotate({
            description:
              'The path globs under which an added file needs a yes, whatever the changes say: a list, or one text split on spaces; absent, or none, where no other added file does.',
          }),
        ),
      }).annotate({
        description:
          "The files that need a yes each: the gate holds only while the run's branch changes one that nobody said yes to at its present content. Every other file it changes under the paths is shown as not accepted, holding nothing.",
      }),
    ),
  }),
]);
