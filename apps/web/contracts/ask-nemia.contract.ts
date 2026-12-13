/**
 * The words the board puts in Nemia's composer when a page asks her about a factory over a range of days (`askWords`, apps/web,
 * src/lib/askNemia.ts). A message to her is text only, so the factory and the range travel in the words: the factory by its name, the
 * range as the two UTC days `nemia stats --from --to` takes, both ends included, the first before the last, and the page's question
 * after them. The person reads and may edit the words before they send them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a page asks her about: the factory by its name, the first and last UTC day of the range (YYYY-MM-DD), and its question. */
export type AskAbout = { readonly factory: string; readonly from: string; readonly to: string; readonly question: string };

/** A UTC day as `nemia stats` takes it, YYYY-MM-DD: ten characters. */
const aDay = (day: string) => day.length === 10;

const askWordsSpec = spec<(about: AskAbout) => string>({
  requires: ({ input: [about] }) =>
    about.factory.length > 0 && aDay(about.from) && aDay(about.to) && about.from <= about.to && about.question.length > 0,
  ensures: {
    namesTheFactory: {
      description: 'The words name the factory, so she reads that factory and no other',
      condition: ({ input: [about], output }) => output.includes(`factory ${about.factory},`),
    },
    namesTheRange: {
      description: 'The words name the range from its first day to its last, as nemia stats takes them',
      condition: ({ input: [about], output }) => output.includes(`from ${about.from} to ${about.to}`),
    },
    endsWithTheQuestion: {
      description: "The page's question closes the words, after the factory and the range",
      condition: ({ input: [about], output }) => output.endsWith(`: ${about.question}`),
    },
  },
});

/** `askWords`'s type, which src/lib/askNemia.ts takes. */
export type AskWords = Implementation<typeof askWordsSpec>;
