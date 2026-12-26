import { Fragment, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { Actor as ActorRead } from 'objects';
import { container, edged } from '../../lib/meaning';
import { Actor } from '../actor/Actor';
import { Body } from '@/components/ui/ds';

/** What a run waits on other runs for, in the package's words: a start `--after` runs (`waiting`) or a person's hold (`holding`). */
type RunWaitFacts = {
  runs: ReadonlyArray<{ run: string; missing: boolean }>;
  word: string;
  message: string | null;
  waitingOnYou: boolean;
};

/** The runs a wait's word names, linked where they stand in it, and the rest of the word as it is. */
function Word({ word, runs }: Pick<RunWaitFacts, 'word' | 'runs'>) {
  return word.split(/([\w-]+)/).map((part, at) => {
    const named = runs.find(({ run }) => run === part);
    if (named === undefined) return part;
    return (
      // oxlint-disable-next-line react/no-array-index-key -- a run is its place in the word
      <Fragment key={at}>
        {named.missing ? (
          <span>{part}</span>
        ) : (
          <Link to="/runs/$runId" params={{ runId: part }} className="underline underline-offset-2">
            {part}
          </Link>
        )}
      </Fragment>
    );
  });
}

/**
 * A run's wait on other runs, on its page, as the CLI's `decide` says it: the CLI `ls`'s word, each run it names linked to its page where
 * the store has it and plain where it does not, and what it waits for. Edged in yours when it never ends without a person, in the grey
 * container at rest. `label` names the banner — `Waiting on runs` for a start `--after` runs, `Held` for a person's hold —
 * and `children` are what a person can do about it, the fixes of each run that never succeeds without one (`WaitFixes`). `actor` is who
 * put a hold, where its file says (`Actor`).
 */
export function RunWait({ label, wait, actor, children }: { label: string; wait: RunWaitFacts; actor?: ActorRead; children?: ReactNode }) {
  return (
    <Body size="medium" component="div" className="contents">
      <section
        aria-label={label}
        data-on-you={wait.waitingOnYou}
        className={`space-y-1 px-3 py-2 ${wait.waitingOnYou ? `border ${edged.yours} bg-surface-container-low` : container.grey}`}
      >
        <p className="font-mono break-words">
          <Word word={wait.word} runs={wait.runs} />
        </p>
        {wait.message !== null && <p data-wait-message>{wait.message}</p>}
        <Actor actor={actor} className="text-inherit" />
        {children}
      </section>
    </Body>
  );
}
