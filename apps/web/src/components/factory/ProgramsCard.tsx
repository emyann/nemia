/**
 * A factory's programs, a card of its settings: what its template keeps running for it, one line each with its state in one word:
 * Pending, Waiting, Running or Down. Drawn for a templated factory only; it says so where the template declares none.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Program } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { MeaningTag, Reading, ReadingLines } from '@/components/look';
import { Body, Card, CardContent, Title } from '@/components/ui/ds';
import { factoryProgramsQuery } from '@/lib/api/factories';
import { instantWords } from '@/lib/instant';
import type { Hue } from '@/lib/meaning';

/** The hue each state is drawn in: Running as alive, Down as failure, the others at rest. */
const HUE: Record<NonNullable<Program['status']>['phase'], Hue> = { Pending: 'grey', Waiting: 'grey', Running: 'alive', Down: 'failure' };

/** One program: its name, what it writes and since when, and its state. */
function ProgramLine({ program: p, now }: { program: Program; now: Date }) {
  const phase = p.status?.phase ?? 'Pending';
  return (
    <li data-factory-program={p.metadata.name} className="flex min-w-0 items-center gap-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <Body component="span" size="medium" className="truncate font-mono">
          {p.metadata.name}
        </Body>
        <Body component="span" size="small" className="truncate text-on-surface-variant">
          writes {p.spec.writes.length === 0 ? 'no condition' : p.spec.writes.join(', ')}
          {p.status?.since !== undefined && <> · since {instantWords(new Date(p.status.since), now)}</>}
        </Body>
      </div>
      <MeaningTag hue={HUE[phase]} data-program-phase={phase}>
        {phase}
      </MeaningTag>
    </li>
  );
}

/** The programs of the factory `name`, read now. */
export function ProgramsCard({ name }: { name: string }) {
  const { data, error } = useQuery(factoryProgramsQuery(name));
  const [now] = useState(() => new Date());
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
        <ul className="flex flex-col gap-3">
          {data.map((p) => (
            <ProgramLine key={p.metadata.name} program={p} now={now} />
          ))}
        </ul>
      )}
    </Card>
  );
}
