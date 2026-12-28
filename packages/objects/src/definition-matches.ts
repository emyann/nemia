/**
 * What a search of a factory's definitions answers (`GET /api/factories/<name>/search`): the lines that match, each by the object that
 * holds it (its kind, name and version) and the step or file of it, never a path of the factory's tree.
 */
import { Schema } from 'effect';
import { describedNumber, ListMeta } from './meta.ts';
import { EDITABLE_KINDS } from './words-definition.ts';

/** The lines of a factory's workflows, agents and skills that match, a page at a time. */
export const DefinitionMatches = Schema.Struct({
  metadata: ListMeta,
  total: describedNumber('How many lines match, on every page together.'),
  items: Schema.Array(
    Schema.Struct({
      kind: Schema.Literals(EDITABLE_KINDS).annotate({ description: 'The kind of the definition the line is in.' }),
      name: Schema.String.annotate({ description: "The definition's name." }),
      resourceVersion: Schema.String.annotate({
        description: 'The version the definition was read at: the one a proposal of edits to it carries.',
      }),
      step: Schema.optionalKey(
        Schema.String.annotate({ description: 'The step of a workflow the line is in, as an edit names it; absent for any other text.' }),
      ),
      file: Schema.optionalKey(
        Schema.String.annotate({
          description:
            "The definition's other file the line is in, as an edit names it; absent with step for its page: a workflow's WORKFLOW.md, an agent's file, a skill's SKILL.md.",
        }),
      ),
      line: describedNumber("The line's number in that text, from 1."),
      text: Schema.String.annotate({ description: 'The line that matches, with no line end.' }),
      cut: Schema.optionalKey(
        Schema.Boolean.annotate({
          description: 'true where the text is only its start, being too long to answer whole; absent otherwise.',
        }),
      ),
    }),
  ).annotate({ description: "The page's lines, by kind, name, then the page, the steps and the files, then line." }),
}).annotate({ identifier: 'DefinitionMatches' });
export type DefinitionMatches = typeof DefinitionMatches.Type;
