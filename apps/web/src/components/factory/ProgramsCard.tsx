/**
 * A factory's programs, a card of its settings: what its template keeps running for it, one line each with what it writes, what it
 * listens to, the Secrets it is given, why it waits or is down, and its state in one word: Pending, Waiting, Running or Down, with Restart
 * where the roles let the person. Narrow, a line stacks; from the card's own `@md` its state and Restart stand at the right. Drawn for a
 * templated factory only; it says so where the template declares none.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { listensWords, type Program } from 'objects';
import { MeaningTag, PendingButton, ReadTrouble } from '@/components/look';
import { Reading, ReadingLines, Refusal } from 'ui/parts';
import { Body, Card, CardContent, Title } from 'ui/ds';
import { factoryProgramsQuery, restartAsked, restartProgram } from '@/lib/api/programs';
import { mayKey, mayQuery } from '@/lib/api/roles';
import { secretsGiven } from '@/lib/secretsGiven';
import { instantWords } from 'ui/facts/instant';
import { PROGRAM_HUE } from '@/lib/words';

/**
 * Which of `programs` the person may start again, by the roles: one review for them all. None while it is out; each where it does not
 * answer, since the call itself is the authority.
 * @param programs The programs drawn.
 */
export function useMayRestart(programs: readonly Program[]) {
  const { data, isError } = useQuery(mayQuery(programs.map(restartAsked)));
  return (program: Program) => isError || (data?.[mayKey(restartAsked(program))]?.may ?? 'no') !== 'no';
}

/**
 * The press that starts a program again, waiting until the new one runs. Drawn where the program runs or is down.
 * @param props.factory The factory's name.
 * @param props.program The program.
 */
export function RestartProgram({ factory, program }: { factory: string; program: Program }) {
  const queryClient = useQueryClient();
  const { name } = program.metadata;
  const restart = useMutation({
    mutationFn: () => restartProgram(factory, name),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: factoryProgramsQuery(factory).queryKey }),
        queryClient.invalidateQueries({ queryKey: ['factories'] }),
      ]),
  });
  const stands = program.status?.phase === 'Running' || program.status?.phase === 'Down';
  if (!stands && !restart.isPending && !restart.isSuccess) return null;
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <PendingButton
        variant="outlined"
        size="xsmall"
        aria-label={`Restart ${name}`}
        pending={restart.isPending || (restart.isSuccess && !stands)}
        onPress={() => restart.mutate()}
      >
        Restart
      </PendingButton>
      {restart.error && <Refusal error={restart.error} not="Not restarted" />}
    </div>
  );
}

/** One program: its name, its state, what it writes, listens to and is given, why it waits or is down, and Restart where `offered`. */
function ProgramLine({ factory, program: p, now, offered }: { factory: string; program: Program; now: Date; offered: boolean }) {
  const phase = p.status?.phase ?? 'Pending';
  const heard = listensWords(p.spec.listens);
  const given = secretsGiven(p.spec.env);
  const since = p.status?.since !== undefined && <> · since {instantWords(new Date(p.status.since), now)}</>;
  return (
    <li
      data-factory-program={p.metadata.name}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 @md:gap-x-0 @md:grid-cols-[minmax(0,1fr)_auto_auto]"
    >
      <Body component="span" size="medium" className="min-w-0 font-mono break-all">
        {p.metadata.name}
      </Body>
      <span className="@md:row-span-2 @md:pl-3">
        <MeaningTag hue={PROGRAM_HUE[phase]} data-program-phase={phase}>
          {phase}
        </MeaningTag>
      </span>
      <div className="col-span-2 flex min-w-0 flex-col @md:col-span-1 @md:col-start-1">
        {(p.spec.writes.length > 0 || heard.length === 0) && (
          <Body component="span" size="small" className="wrap-anywhere text-on-surface-variant">
            writes {p.spec.writes.length === 0 ? 'no condition' : p.spec.writes.join(', ')}
            {heard.length === 0 && since}
          </Body>
        )}
        {heard.length > 0 && (
          <Body component="span" size="small" data-program-listens className="wrap-anywhere text-on-surface-variant">
            listens to {heard.join('; ')}
            {since}
          </Body>
        )}
        {given.length > 0 && (
          <Body component="span" size="small" data-program-secrets className="wrap-anywhere text-on-surface-variant">
            given {given.join(', ')}
          </Body>
        )}
        {p.status?.message !== undefined && (
          <Body component="span" size="small" data-program-message className="wrap-anywhere">
            {p.status.message}
          </Body>
        )}
      </div>
      {offered && (
        <div className="col-span-2 min-w-0 pt-1 empty:hidden @md:col-span-1 @md:col-start-3 @md:row-span-2 @md:row-start-1 @md:pt-0 @md:pl-3">
          <RestartProgram factory={factory} program={p} />
        </div>
      )}
    </li>
  );
}

/** The programs of the factory `name`, read now. */
export function ProgramsCard({ name }: { name: string }) {
  const { data, error } = useQuery(factoryProgramsQuery(name));
  const [now] = useState(() => new Date());
  const mayRestart = useMayRestart(data ?? []);
  return (
    <Card variant="outlined" data-factory-programs={name} classNames={{ content: 'gap-3' }}>
      <CardContent
        headline={
          <Title size="medium" component="h2">
            Programs <span className="text-on-surface-variant">{data?.length ?? ''}</span>
          </Title>
        }
        supportingText="Runs beside the factory; steps wait on what it writes."
        classNames={{ header: 'mb-0' }}
      />
      {data === undefined && error ? (
        <ReadTrouble what="the programs" error={error} />
      ) : data === undefined ? (
        <Reading label="Reading programs…">
          <Body component="div" size="medium">
            <ReadingLines widths={['w-1/2', 'w-2/3']} className="gap-3" />
          </Body>
        </Reading>
      ) : data.length === 0 ? (
        <Body component="p" size="medium" className="text-on-surface-variant">
          No programs
        </Body>
      ) : (
        <ul className="@container flex flex-col gap-3">
          {data.map((p) => (
            <ProgramLine key={p.metadata.name} factory={name} program={p} now={now} offered={mayRestart(p)} />
          ))}
        </ul>
      )}
    </Card>
  );
}
