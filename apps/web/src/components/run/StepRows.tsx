/**
 * The run's step list: a row for each step that did work, in the run's order (`rowsOf`), then the nodes that did nothing folded into one
 * line, `N more: …` with each one's fact, which opens to their rows when pressed. Only two nodes or more fold. A row the address
 * names (`#step-<name>`) is scrolled into view once the rows are drawn, the fold open where it holds it: the browser's own jump is early.
 */
import { useEffect, useState } from 'react';
import { useLocation } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '@/lib/api/agents';
import { stepAnchor } from '@/lib/asks';
import { factNodeOf, factOf, rowNodesOf, rowsOf } from '@/lib/runOverview';
import type { RunDetail } from '@/lib/runView';
import { Body, Pressable } from '@/components/ui/ds';
import { StepRow } from './StepRow';

/** A folded node, said by its name and what it did. */
function foldedWords(run: RunDetail, name: string) {
  const own = run.steps.find((s) => s.name === name);
  if (!own) return name;
  const node = factNodeOf(run, own);
  const fact = factOf(node);
  return fact === 'skipped' ? `${name} skipped` : fact === 'routed' ? `${name} took the route ${node.routed}` : name;
}

/** The step list of the run `run`. */
export function StepRows({ run }: { run: RunDetail }) {
  const agents = useQuery(agentsQuery);
  const { rows, folded } = rowsOf(rowNodesOf(run));
  const hash = useLocation({ select: (l) => l.hash });
  const aimed = folded.some((name) => stepAnchor(name) === hash);
  const [open, setOpen] = useState(aimed);
  const [seen, setSeen] = useState(hash);
  if (seen !== hash) {
    setSeen(hash);
    if (aimed) setOpen(true);
  }
  useEffect(() => {
    document.getElementById(hash)?.scrollIntoView({ block: 'center' });
  }, [hash, open]);
  return (
    <section aria-label="Steps" data-step-rows={rows.length} className="min-w-0 space-y-2">
      {rows.map((name) => (
        <StepRow key={name} run={run} step={name} agents={agents.data} />
      ))}
      {folded.length > 0 && (
        <>
          <Body size="medium">
            <Pressable
              data-step-fold={folded.length}
              aria-expanded={open}
              className="inline text-left underline underline-offset-2"
              onPress={() => setOpen(!open)}
            >
              {folded.length} more: {folded.map((name) => foldedWords(run, name)).join(', ')}
            </Pressable>
          </Body>
          {open && folded.map((name) => <StepRow key={name} run={run} step={name} agents={agents.data} />)}
        </>
      )}
    </section>
  );
}
