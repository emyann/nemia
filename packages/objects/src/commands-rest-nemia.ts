/**
 * The words of Nemia's status read: `nemia status`. A subscription is written by `nemia apply` and taken back by `nemia delete`. Pure.
 */
import type { CommandWords } from './command.ts';

/** `nemia status`: where Nemia is, and each binding that names her. */
export const STATUS_WORDS = {
  name: 'status',
  served: [{ endpoint: 'nemia.status' }],
  usage: '',
  help: [
    'Nemia, the store\'s own agent: where she is, how to reach her, and each',
    'binding that names her (the factory and the role). A factory she is bound',
    'to nothing in is left alone; edit lets her act and asks you what waits on',
    'you; admin lets her answer too, under the rules you confirmed',
    '(nemia policy <agent>). Her session stops once no binding names her',
  ],
  spec: {
    positionals: [],
    flags: [],
    unknown: (arg) => `nemia status takes no argument, not ${arg}: nemia status.`,
  },
  writes: false,
  class: 'read',
  only: { side: 'cli', why: "the api serves it as the nemia group's `status` of `objects`' Api, calling this handler" },
} as const satisfies CommandWords;

/** Nemia's and the subscriptions' words, in the order the help lists them. */
export const REST_NEMIA_WORDS = [STATUS_WORDS] as const satisfies readonly CommandWords[];
