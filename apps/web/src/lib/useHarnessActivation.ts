/**
 * The activation of a harness, as Setup and the welcome both drive the one `HarnessChoice`: the harness being activated and how far it
 * got, worked out from the readiness read alone (`harnessActivation`), so a reload shows an install in flight, a failed one and a
 * finished one as they stand; the fixes started on this visit beside them, the skip kept in this browser, and a check turn started and
 * followed until it settles, its live check laid over the readiness read's (`checkedInstall`). A start stays pending until the read
 * reports it, and once a fix or a turn ends the readiness read is read again.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Fix, FixStart, ReadinessPiece } from 'objects';
import { readinessQuery, startFix, startTurn, turnQuery } from './api/readiness.ts';
import { forgetHarnessSkip, keepHarnessSkip, readHarnessSkipped } from './harnessSkip.ts';
import { harnessActivation, harnessChoices } from './setup.ts';

/**
 * The activation's state and what drives it, over the readiness read's `pieces`.
 * @param pieces The readiness read's pieces, as the page read them.
 */
export function useHarnessActivation(pieces: readonly ReadinessPiece[]) {
  const queryClient = useQueryClient();
  const [fixes, setFixes] = useState<Fix[]>([]);
  const [skipped, setSkipped] = useState(readHarnessSkipped);
  const [turnId, setTurnId] = useState<string>();
  const start = useMutation({
    mutationFn: ({ start }: { start: FixStart; key: string }) => startFix(start),
    onSuccess: async (fix) => {
      await queryClient.invalidateQueries({ queryKey: readinessQuery.queryKey });
      setFixes((started) => [fix, ...started.filter((f) => f.id !== fix.id)]);
    },
  });
  const turnStart = useMutation({ mutationFn: (harness: string) => startTurn(harness), onSuccess: (turn) => setTurnId(turn.id) });
  const turn = useQuery({ ...turnQuery(turnId ?? ''), enabled: turnId !== undefined });
  const turnState = turn.data?.check.state;
  useEffect(() => {
    if (turnState !== undefined && turnState !== 'running') void queryClient.invalidateQueries({ queryKey: readinessQuery.queryKey });
  }, [turnState, queryClient]);
  const ended = () => {
    void queryClient.invalidateQueries({ queryKey: readinessQuery.queryKey });
  };
  const onStart = (fix: FixStart, key: string) => start.mutate({ start: fix, key });
  const starts = {
    onStart,
    ...(start.isPending ? { starting: start.variables.key } : {}),
    ...(start.isError ? { refused: { key: start.variables.key, message: start.error.message } } : {}),
  };
  const choices = harnessChoices(pieces);
  const activation = harnessActivation(choices);
  const named = choices.find((choice) => choice.name === activation?.name);
  const chosen = activation?.stage === 'failed' ? undefined : named;
  const failed = activation?.stage === 'failed' ? named : undefined;
  const runOf = (choice: (typeof choices)[number] | undefined) => {
    const last = choice?.install.lastInstall;
    return choice === undefined || last === undefined
      ? undefined
      : ({
          id: last.id,
          need: choice.install.name,
          phase: last.phase,
          output: '',
          ...(last.exitCode === undefined ? {} : { exitCode: last.exitCode }),
        } satisfies Fix);
  };
  const installIds = new Set(
    choices.flatMap((choice) => (choice.install.lastInstall === undefined ? [] : [choice.install.lastInstall.id])),
  );
  const checkedInstall = (install: ReadinessPiece) => {
    const live = turn.data;
    if (live === undefined || install.harness?.name !== live.harness || install.checks === undefined) return install;
    return { ...install, checks: install.checks.map((check) => (check.name === 'turn' ? live.check : check)) };
  };
  return {
    choices,
    chosen,
    failed,
    runOf,
    others: fixes.filter((fix) => !installIds.has(fix.id)),
    installed: chosen?.install.state === 'met',
    ended,
    starts,
    skipped,
    checkedInstall,
    skip: () => {
      keepHarnessSkip();
      setSkipped(true);
    },
    askAgain: () => {
      forgetHarnessSkip();
      setSkipped(false);
    },
    /** What runs the check turn of `harness`, and what its start says. */
    turnOf: (harness: string) => ({
      onRun: () => turnStart.mutate(harness),
      ...(turnStart.isPending && turnStart.variables === harness ? { pending: true } : {}),
      ...(turnStart.isError && turnStart.variables === harness ? { refused: turnStart.error.message } : {}),
    }),
  };
}
