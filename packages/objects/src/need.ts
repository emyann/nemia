/**
 * A machine need a workflow or a place declares (`Need`): what must be there on the server before a run, the command that says it is and
 * the fixes that put it there. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { FIX_KINDS, NEED_SCOPES } from './words.ts';

/** An answer a fix asks the person for before it runs, given to its command as `NEMIA_ANSWER_<NAME>` (its name in capitals). */
export const NeedAsk = Schema.Struct({
  name: Schema.String.annotate({
    description: 'The name of the answer, given to the fix command as NEMIA_ANSWER_<NAME>, its name in capitals.',
  }),
  message: Schema.String.annotate({ description: 'The question put to the person.' }),
});
export type NeedAsk = typeof NeedAsk.Type;

/**
 * A fix of a need: the shell command that puts it in place, what it does in words, the answers it asks first, the pattern of a code
 * its output shows a person (a device code), which the board and the client show large, and its kind (`FIX_KINDS`: `puts` where left
 * out, `typed` for one a person types on the server, `removes` for one that takes the need away).
 */
export const NeedFix = Schema.Struct({
  command: Schema.String.annotate({ description: 'The shell command that puts the need in place.' }),
  message: Schema.String.annotate({ description: 'What the fix does, in words.' }),
  asks: Schema.optionalKey(Schema.Array(NeedAsk).annotate({ description: 'The answers it asks the person for before it runs.' })),
  code: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The pattern of a code its output shows a person, such as a device code, which the board and the client show large.',
    }),
  ),
  kind: Schema.optionalKey(
    Schema.Literals(FIX_KINDS).annotate({
      description: 'Its kind: puts where left out, typed for one a person types on the server, removes for one that takes the need away.',
    }),
  ),
});
export type NeedFix = typeof NeedFix.Type;

/**
 * A machine need a workflow or a place declares: its name, what it is in words, the shell command whose exit 0 says it is in place, the
 * fixes that put it there, `fills`, the name of a place's need whose fixes this one's come before (a git identity, say), and
 * `scope` (`NEED_SCOPES`: `machine` where left out, `repository` for a need checked and fixed in each factory's repository).
 */
export const Need = Schema.Struct({
  name: Schema.String.annotate({ description: "The need's name." }),
  message: Schema.String.annotate({ description: 'What the need is, in words.' }),
  check: Schema.String.annotate({ description: 'The shell command whose exit 0 says the need is in place.' }),
  fixes: Schema.optionalKey(Schema.Array(NeedFix).annotate({ description: 'The fixes that put the need in place.' })),
  fills: Schema.optionalKey(
    Schema.String.annotate({
      description: "The name of a place's need whose fixes this one's come before, a git identity, say.",
    }),
  ),
  scope: Schema.optionalKey(
    Schema.Literals(NEED_SCOPES).annotate({
      description: "Where it is checked and fixed: machine where left out, repository in each factory's repository.",
    }),
  ),
});
export type Need = typeof Need.Type;
