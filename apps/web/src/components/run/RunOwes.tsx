/**
 * What a run still owes in its setup or its teardown, in its head: a box titled by the phase, a row for its worktree and one for each duty
 * (`owesOf`), each its name, how it stands in a word or two, the program that holds it with where that program stands, and Skip where a
 * person may skip it. Nothing for a run that owes nothing. Narrow, a row stacks: its name, its program, then Skip on a line of its own.
 *
 * Only a row a person skipped moves: it fades and folds and the rows under it close the gap, the box staying until the last has gone. A row
 * that comes or goes as the run is read again is drawn at once (the group's `view`).
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Program } from 'objects';
import { MeaningTag, Moving, MovingGroup, PendingButton, useEmptied } from '@/components/look';
import { Body, Button, Label } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { factoryProgramsQuery } from '@/lib/api/factories';
import { skipDuty } from '@/lib/api/runs';
import { namespaceOf } from '@/lib/factories';
import { instantWhole } from '@/lib/instant';
import { owesOf, type OwesRow } from '@/lib/runOwes';
import type { RunDetail } from '@/lib/runView';
import { runsMoved } from '@/lib/runWrites';
import { useNow } from '@/lib/useNow';
import { PROGRAM_HUE } from '@/lib/words';

/** What the box is told of a row's skip: its press sent, taken or refused. */
type Skipping = { onSent: () => void; onTaken: () => void; onRefused: () => void };

/** The skip of the asking `asking` of the duty `name` of `run`, the run read again once it is taken or refused. */
function useSkip(run: RunDetail, name: string, asking: number, { onSent, onTaken, onRefused }: Skipping) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => skipDuty(namespaceOf(run.factory), run.id, name, asking),
    onMutate: onSent,
    onSuccess: () => {
      onTaken();
      return runsMoved(queryClient, run.id);
    },
    onError: () => {
      onRefused();
      return runsMoved(queryClient, run.id);
    },
  });
}

/**
 * Skip, asked twice as a lift and a prune are, since nothing on the page undoes it: Skip… asks, and Skip skips the duty as the CLI's
 * `condition` does. The question takes the focus as it opens, so a press held down answers nothing, and Keep it gives it back. A refusal is
 * said under the row, in the api's words.
 */
function Skip({ run, name, asking, ...told }: { run: RunDetail; name: string; asking: number } & Skipping) {
  const [open, setOpen] = useState(false);
  const was = useRef(open);
  const question = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const skip = useSkip(run, name, asking, told);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    (open ? question : button).current?.focus();
  }, [open]);
  if (!open)
    return (
      <Button
        ref={button}
        variant="outlined"
        size="xsmall"
        data-skip={name}
        aria-label={`Skip ${name}…`}
        onPress={() => setOpen(true)}
        className="@xl/page:ml-auto"
      >
        Skip…
      </Button>
    );
  return (
    <>
      <div
        ref={question}
        role="group"
        aria-label={`Skip ${name}?`}
        tabIndex={-1}
        data-skip-question={name}
        className={focusRing({ className: 'flex min-w-0 flex-wrap items-center gap-2 @xl/page:ml-auto' })}
      >
        <Body size="small" component="span" className="min-w-0 wrap-anywhere">
          Skip {name}?
        </Body>
        <PendingButton pending={skip.isPending} variant="outlined" size="xsmall" onPress={() => skip.mutate()}>
          {skip.isPending ? 'Skipping…' : 'Skip'}
        </PendingButton>
        <Button
          variant="outlined"
          size="xsmall"
          isDisabled={skip.isPending}
          onPress={() => {
            skip.reset();
            setOpen(false);
          }}
        >
          Keep it
        </Button>
      </div>
      {skip.isError && (
        <Body size="small" component="p" role="alert" data-skip-refused className="basis-full text-failure wrap-anywhere">
          {skip.error.message}
        </Body>
      )}
    </>
  );
}

/** The program that holds a duty, with where it stands where the factory's programs were read and hold it. */
function Holder({ name, programs }: { name: string; programs: readonly Program[] | undefined }) {
  const program = programs?.find((one) => one.metadata.name === name);
  const phase = program && (program.status?.phase ?? 'Pending');
  return (
    <span data-owes-program={name} className="flex min-w-0 flex-wrap items-center gap-2">
      <Body size="small" component="span" colorRole="on-surface-variant" className="min-w-0 font-mono wrap-anywhere">
        {name}
      </Body>
      {phase && (
        <MeaningTag hue={PROGRAM_HUE[phase]} data-program-phase={phase}>
          {phase}
        </MeaningTag>
      )}
    </span>
  );
}

/** One row: its name and its word, its program, its Skip, and under them what the row says of why, where it says something. */
function Row({ run, row, programs, ...told }: { run: RunDetail; row: OwesRow; programs: readonly Program[] | undefined } & Skipping) {
  return (
    <div className="flex flex-col items-start gap-2 py-1.5 @xl/page:flex-row @xl/page:flex-wrap @xl/page:items-center @xl/page:gap-x-3">
      <span className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
        <Body size="medium" component="span" className="min-w-0 font-mono wrap-anywhere">
          {row.name}
        </Body>
        <MeaningTag hue={row.hue} title={row.goes === null ? undefined : instantWhole(new Date(row.goes))}>
          {row.word}
        </MeaningTag>
      </span>
      {row.program !== null && <Holder name={row.program} programs={programs} />}
      {row.skip !== null && <Skip run={run} name={row.name} asking={row.skip} {...told} />}
      {row.message !== null && (
        <Body size="small" component="p" data-owes-message colorRole="on-surface-variant" className="basis-full wrap-anywhere">
          {row.message}
        </Body>
      )}
    </div>
  );
}

/** The first Skip of a row under `row`. */
const skipUnder = (row: Element) => {
  for (let next = row.nextElementSibling; next !== null; next = next.nextElementSibling) {
    const skip = next.querySelector<HTMLElement>('[data-skip]');
    if (skip) return skip;
  }
  return null;
};

/**
 * What `run` owes, in a box. Once a skip is taken its row leaves, and the focus it held goes to the next row's Skip, else to the box's
 * title; `onEmptied` takes it where the row was the last, as the box goes.
 */
export function RunOwes({ run, onEmptied }: { run: RunDetail; onEmptied: () => void }) {
  const rows = owesOf(run, new Date(useNow(60_000)));
  const [sent, setSent] = useState<readonly string[]>([]);
  const [taken, setTaken] = useState<readonly string[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const title = useRef<HTMLElement>(null);
  const held = rows.some((row) => row.program !== null);
  const { data: programs } = useQuery({ ...factoryProgramsQuery(namespaceOf(run.factory)), enabled: held });
  const shown = rows.filter((row) => !taken.includes(row.key));
  const view = [...new Set([...rows.map((row) => row.key), ...sent])].sort((a, b) => a.localeCompare(b)).join('\n');
  const emptied = useEmptied(shown.length, view);
  if (emptied.drawn) return null;

  const leave = (key: string) => {
    const row = [...(list.current?.children ?? [])].find((one) => one.getAttribute('data-owes') === key);
    const active = document.activeElement;
    if (row && (row.contains(active) || active === document.body)) {
      if (shown.length === 1) onEmptied();
      else (skipUnder(row) ?? title.current)?.focus();
    }
    setTaken((all) => [...all, key]);
  };
  return (
    <div data-run-owes className="border border-outline-variant px-3 py-2">
      <Label ref={title} size="large" component="h2" tabIndex={-1} data-owes-title className={focusRing({ className: 'w-fit' })}>
        {run.teardown === null ? 'Setup' : 'Teardown'}
      </Label>
      <ul ref={list}>
        <MovingGroup view={view} onExited={emptied.onExited}>
          {shown.map((row) => (
            <Moving as="li" moved="row" key={row.key} data-owes={row.key}>
              <Row
                run={run}
                row={row}
                programs={programs}
                onSent={() => setSent((all) => [...all, row.key])}
                onTaken={() => leave(row.key)}
                onRefused={() => setSent((all) => all.filter((key) => key !== row.key))}
              />
            </Moving>
          ))}
        </MovingGroup>
      </ul>
    </div>
  );
}
