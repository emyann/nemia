/**
 * A factory's programs on its settings page: the long-lived commands its template keeps running for it, one row each with its name, the
 * conditions it writes and where its task runs now: Running with its restarts and since when, Pending before it is filed, Waiting
 * while the runtime has not admitted it (with why), or Down with what to type so it runs again. A factory whose template declares
 * none draws nothing, and no page of its own is made for them.
 */
import { useQuery } from '@tanstack/react-query';
import type { Program } from 'objects';
import { Body, Tag, Title } from '@/components/ui/ds';
import { factoryProgramsQuery } from '@/lib/api/factories';

/**
 * One program: its name, its phase in a tag, what it writes, and since when and how often it was started again; its fix where it is
 * Down.
 */
function ProgramRow({ program: p }: { program: Program }) {
  const phase = p.status?.phase ?? 'Pending';
  return (
    <li data-factory-program={p.metadata.name} className="flex flex-col gap-2 border border-outline-variant p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Title size="small" component="span">
          {p.metadata.name}
        </Title>
        <Tag variant="outlined" data-program-phase={phase}>
          {phase}
        </Tag>
        <Body size="medium" component="span" colorRole="on-surface-variant">
          writes {p.spec.writes.length === 0 ? 'no condition' : p.spec.writes.join(', ')}
        </Body>
      </div>
      {p.status?.since !== undefined && (
        <Body size="medium" colorRole="on-surface-variant">
          {phase === 'Waiting' ? (
            <>Waiting since {p.status.since}.</>
          ) : (
            <>
              {phase === 'Down' ? 'Down' : 'Up'} since {p.status.since}, started again {p.status.restarts}{' '}
              {p.status.restarts === 1 ? 'time' : 'times'}.
            </>
          )}
        </Body>
      )}
      {p.status?.message !== undefined && (
        <Body size="medium" data-program-fix>
          {p.status.message}
        </Body>
      )}
    </li>
  );
}

/** The programs of the factory `name`, read now; nothing where it has none or they are not read yet. */
export function FactoryPrograms({ name }: { name: string }) {
  const { data } = useQuery(factoryProgramsQuery(name));
  if (data === undefined || data.length === 0) return null;
  return (
    <section aria-label="Programs" data-factory-programs={name} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Title size="medium" component="h2">
          Programs
        </Title>
        <Body size="medium" colorRole="on-surface-variant">
          What this factory's template keeps running for it: each writes the conditions that steps wait on. The daemon starts one again when
          it ends.
        </Body>
      </div>
      <ul className="flex flex-col gap-2">
        {data.map((p) => (
          <ProgramRow key={p.metadata.name} program={p} />
        ))}
      </ul>
    </section>
  );
}
