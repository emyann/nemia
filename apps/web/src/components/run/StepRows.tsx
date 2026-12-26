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

/** How long a row the address names is held in view while what stands above it is still being drawn, in ms. */
const HELD_MS = 2000;

/**
 * Scrolls the row the address names (`#step-<name>`) to the middle and keeps it there while the page above it changes height — the asks
 * and the figures are read after the rows are drawn — until a person scrolls, presses a key or `HELD_MS` pass. It watches the boxes that
 * hold the row, which grow with what is drawn above it: the frame's own children keep the window's height.
 * @param hash The address's hash.
 */
function keepInView(hash: string) {
  const row = document.getElementById(hash);
  if (!row) return undefined;
  const align = () => row.scrollIntoView({ block: 'center' });
  align();
  const watch = new ResizeObserver(align);
  const page = row.closest('[data-frame-page]');
  for (let box = row.parentElement; box && box !== page; box = box.parentElement) watch.observe(box);
  const stop = () => watch.disconnect();
  const timer = setTimeout(stop, HELD_MS);
  const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  for (const name of events) window.addEventListener(name, stop, { once: true, passive: true });
  return () => {
    clearTimeout(timer);
    stop();
    for (const name of events) window.removeEventListener(name, stop);
  };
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
  useEffect(() => keepInView(hash), [hash, open]);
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
