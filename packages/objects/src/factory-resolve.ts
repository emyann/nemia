/**
 * A conflict of a factory's upgrade given its choice: what the write is sent (`FactoryResolveWrite`) and what it answers
 * (`FactoryResolved`). The conflicts themselves are the preview's (`FactoryUpgradePlan`, `factory.ts`). Plain Schemas of JSON.
 */
import { Schema } from 'effect';
import { PROPOSABLE_KINDS } from './words.ts';

/**
 * The person's choice for one conflict of an upgrade (`POST /api/factories/<factory>/resolve`): the conflict, as the preview names it,
 * and one of `ours`, `theirs`, `both` and `text`, the words it becomes — the text of a file, never its path.
 */
export const FactoryResolveWrite = Schema.Struct({
  conflict: Schema.String.annotate({ description: 'The conflict, as the preview names it.' }),
  ours: Schema.optionalKey(Schema.Boolean.annotate({ description: "Whether to keep the factory's side." })),
  theirs: Schema.optionalKey(Schema.Boolean.annotate({ description: "Whether to take the template's side." })),
  both: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        "Whether to take both sides, where the preview says the conflict's `both`: the rewording in place of the base's lines inside the side that kept them.",
    }),
  ),
  text: Schema.optionalKey(Schema.String.annotate({ description: 'The words the conflict becomes: the text of a file, never its path.' })),
});
export type FactoryResolveWrite = typeof FactoryResolveWrite.Type;

/**
 * What a choice wrote: the factory, the conflict, the version, the file the choices are kept in, the text both sides compose where the
 * choice was both, the conflicts still without one and those of them that may take both, the object proposed as the choices of its
 * conflicts compose it where one was (its kind, name and proposal), and the proposals the merge waits on.
 */
export const FactoryResolved = Schema.Struct({
  name: Schema.String.annotate({ description: 'The factory.' }),
  at: Schema.String.annotate({ description: 'The conflict the choice was for.' }),
  to: Schema.String.annotate({ description: 'The version of the upgrade.' }),
  file: Schema.String.annotate({ description: 'The file the choices are kept in.' }),
  text: Schema.optionalKey(
    Schema.String.annotate({ description: 'The text both sides compose, kept as the choice; absent where the choice was not both.' }),
  ),
  left: Schema.Array(Schema.String).annotate({ description: 'The conflicts still without a choice.' }),
  leftBoth: Schema.Array(Schema.String).annotate({ description: 'Those still without a choice that may take both sides.' }),
  proposed: Schema.optionalKey(
    Schema.Struct({
      kind: Schema.Literals(PROPOSABLE_KINDS).annotate({ description: 'The kind of the object proposed.' }),
      name: Schema.String.annotate({ description: 'The name of the object proposed.' }),
      proposal: Schema.String.annotate({ description: 'The proposal made of it.' }),
    }).annotate({ description: 'The object proposed as the choices of its conflicts compose it; absent where none was.' }),
  ),
  waits: Schema.Array(Schema.String).annotate({ description: 'The proposals the merge waits on.' }),
});
export type FactoryResolved = typeof FactoryResolved.Type;
