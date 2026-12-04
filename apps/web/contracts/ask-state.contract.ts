/**
 * Where an ask of Nemia's stands in her chat (`askState`, src/lib/chatFollowing.ts): the one reading every part of the board reads it by.
 * Her presence counts the asks that wait on the person by it (`asksOpen`), the composer answers one by it (`askInWords`), and the three
 * parts that draw an ask (`ChatAsk`, `ChatActions`, `ChatAskMany`) draw their tag and their controls by it. An ask the person answered
 * is answered, whatever else is said of it; one whose call stopped waiting with nothing answered (`cutAt`: her session let go or died
 * between the ask and the answer) is cut, and takes no answer; and only an ask neither answered nor cut is open, and waits on the person.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where an ask stands: waiting on the person, answered by them, or cut with nothing answered. */
export type AskState = 'open' | 'answered' | 'cut';

/**
 * What of an ask says where it stands, as her chat's event carries it (`objects`' ask fields): the person's answer by each question's
 * words once given (`chose`), and when the call that asked it stopped waiting with nothing answered (`cutAt`).
 */
export type AskMarks = { readonly chose?: { readonly [question: string]: string }; readonly cutAt?: string };

/** Whether the person has answered the ask. */
const chosen = (ask: AskMarks) => ask.chose !== undefined;

/** Whether the call that asked it was cut. */
const cut = (ask: AskMarks) => ask.cutAt !== undefined;

const askStateSpec = spec<(ask: AskMarks) => AskState>({
  ensures: {
    answeredExactlyWhenChosen: {
      description: 'An ask is answered exactly when the person has answered it, whether or not its call was cut since',
      condition: ({ input: [ask], output }) => (output === 'answered') === chosen(ask),
    },
    cutExactlyWhenCutUnanswered: {
      description: 'An ask is cut exactly when its call stopped waiting and the person had answered nothing',
      condition: ({ input: [ask], output }) => (output === 'cut') === (!chosen(ask) && cut(ask)),
    },
    openExactlyWhenNothingSettledIt: {
      description: 'An ask waits on the person exactly when it is neither answered nor cut',
      condition: ({ input: [ask], output }) => (output === 'open') === (!chosen(ask) && !cut(ask)),
    },
  },
});

/** `askState`'s type, which src/lib/chatFollowing.ts takes. */
export type AskStateOf = Implementation<typeof askStateSpec>;
