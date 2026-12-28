import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { Actor as ActorRead } from 'objects';
import { container, edged } from '../../lib/meaning';
import { Actor } from '@/components/look';
import { Body } from '@/components/ui/ds';

/** What a run waits on other runs for, in the package's words: a start `--after` runs (`waiting`) or a person's hold (`holding`). */
type RunWaitFacts = {
  runs: ReadonlyArray<{ run: string; missing: boolean }>;
  word: string;
  message: string | null;
  waitingOnYou: boolean;
};

/**
 * A run's wait on other runs, on its page, as the CLI's `decide` says it: the CLI `ls`'s word, which names each run, and what it waits
 * for. A run is linked to its page where the store has it and plain where it does not: by the word itself where it is the one run, in a
 * list under it where they are several. Edged in yours when it never ends without a person, in the grey container at rest. `label` names
 * the banner — `Waiting on runs` for a start `--after` runs, `Held` for a person's hold — and `children` are what a person can do about
 * it, the fixes of each run that never succeeds without one (`WaitFixes`). `actor` is who put a hold, where its file says (`Actor`).
 */
export function RunWait({ label, wait, actor, children }: { label: string; wait: RunWaitFacts; actor?: ActorRead; children?: ReactNode }) {
  const [first, ...others] = wait.runs;
  const only = others.length === 0 && first?.missing === false ? first.run : null;
  return (
    <Body size="medium" component="div" className="contents">
      <section
        aria-label={label}
        data-on-you={wait.waitingOnYou}
        className={`space-y-1 px-3 py-2 ${wait.waitingOnYou ? `border ${edged.yours} bg-surface-container-low` : container.grey}`}
      >
        <p className="font-mono break-words">
          {only === null ? (
            wait.word
          ) : (
            <Link to="/runs/$runId" params={{ runId: only }} className="underline underline-offset-2">
              {wait.word}
            </Link>
          )}
        </p>
        {wait.message !== null && <p data-wait-message>{wait.message}</p>}
        <Actor actor={actor} className="text-inherit" />
        {others.length > 0 && (
          <Body size="small" component="div" className="contents">
            <ul className="flex flex-wrap gap-x-3">
              {wait.runs.map((w) => (
                <li key={w.run}>
                  {w.missing ? (
                    <span className="font-mono">{w.run}</span>
                  ) : (
                    <Link to="/runs/$runId" params={{ runId: w.run }} className="font-mono underline underline-offset-2">
                      {w.run}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </Body>
        )}
        {children}
      </section>
    </Body>
  );
}
