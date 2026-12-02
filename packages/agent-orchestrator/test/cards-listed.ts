/**
 * The cards `nemia get cards` lists, read as the package judges them: every card with its state (`inboxJudged`), narrowed by `-l`
 * selectors (`selectsLabels`) and, unless `--all`, to those whose run has not ended (`cardInPlay`). The client prints them and counts
 * those left out (`apps/cli`); this is the package's own reading for a test of what the judgement answers.
 */
import { Effect } from 'effect';
import { selectsLabels } from '../src/watch/selector.ts';
import { selectorsIn } from '../src/command/entry.verb.ts';
import { setting } from '../src/config/config.store.ts';
import { howOf } from '../src/summary/how.verb.ts';
import { EngineService } from '../src/runtime-client.ts';
import { cardInPlay, cardLabels } from '../src/inbox/inbox.ts';
import { inboxJudged } from '../src/inbox/inbox.verb.ts';

/**
 * The cards the words `argv` (`--all`, `-l <selector>`) ask for, and whether the default factory starts them.
 * @param argv The words after `nemia get cards`.
 */
export const cardsListed = (argv: readonly string[]) =>
  Effect.gen(function* () {
    const selector = argv.flatMap((word, at) => (word === '-l' ? [argv[at + 1] ?? ''] : []));
    const selectors = yield* selectorsIn({ selector });
    const judged = yield* inboxJudged(yield* EngineService, yield* howOf());
    const selected = judged.filter((card) => selectsLabels(selectors, cardLabels(card)));
    return {
      cards: argv.includes('--all') ? selected : selected.filter(cardInPlay),
      defaultStarts: yield* setting('defaultFactoryStarts'),
    };
  });
