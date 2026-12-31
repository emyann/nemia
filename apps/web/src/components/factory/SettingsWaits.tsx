/**
 * What waits on the person, above a factory's tabs: its own file that does not read, its rules that do not read, an upgrade's conflicts,
 * a program that is Down and a place a harness does not trust, one row each in the order of what it stops (`waitsOf`). Draws nothing
 * where nothing waits.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Program } from 'objects';
import { CutFrame, MeaningTag, TextLink, PendingButton } from '@/components/look';
import { Body, Title } from 'ui/ds';
import { trustFactory, type Factory } from '@/lib/api/factories';
import { waitsOf, type SettingsWait } from '@/lib/factorySettings';
import { ink } from 'ui/facts/meaning';
import { RestartProgram, useMayRestart } from './ProgramsCard';

/** One row of the banner: what waits, marked `data-wait` with its kind, and what a person can do. */
function Row({ wait, head, children }: { wait: SettingsWait; head: string; children?: React.ReactNode }) {
  return (
    <li data-wait={wait} className="flex min-w-0 flex-col gap-1">
      <Title component="span" size="small">
        {head}
      </Title>
      {children !== undefined && (
        <Body component="div" size="medium" className="flex min-w-0 flex-col gap-1 text-on-surface-variant">
          {children}
        </Body>
      )}
    </li>
  );
}

type Shown = Pick<Factory, 'name' | 'error' | 'upgrade' | 'untrusted'>;

const MONO = `font-mono break-words whitespace-pre-wrap ${ink.failure}`;

/** The rows that read a file or an upgrade: the factory's file, its rules and the conflicts of an upgrade. */
function FileRow({ wait, factory, rulesError }: { wait: 'error' | 'rules' | 'conflicts'; factory: Shown; rulesError: string | null }) {
  if (wait === 'error')
    return (
      <Row wait={wait} head="Factory file unreadable">
        <Body component="span" size="small" className={MONO}>
          {factory.error}
        </Body>
      </Row>
    );
  if (wait === 'rules')
    return (
      <Row wait={wait} head="Rules unreadable: no run starts">
        <Body component="span" size="small" className={MONO}>
          {rulesError}
        </Body>
        <TextLink to="/factories/$factory/settings" params={{ factory: factory.name }} search={{ tab: 'rules' }}>
          Open rules
        </TextLink>
      </Row>
    );
  const conflicts = factory.upgrade?.conflicts ?? [];
  return (
    <Row
      wait={wait}
      head={`Upgrade to ${factory.upgrade?.to ?? ''}: ${conflicts.length} conflicting ${conflicts.length === 1 ? 'file' : 'files'}`}
    >
      {conflicts.map((c) => (
        <Body component="span" size="small" key={c.at} data-wait-conflict={c.at} className="font-mono [overflow-wrap:anywhere]">
          {c.at}
          {c.proposal !== null && (
            <>
              {' '}
              <TextLink to="/factories/$factory/proposals/$name" params={{ factory: factory.name, name: c.proposal.name }}>
                Its proposal
              </TextLink>
            </>
          )}
        </Body>
      ))}
    </Row>
  );
}

/** The row of the programs that are Down, each with its words and Restart where the roles let the person. */
function DownRow({ factory, downs }: { factory: string; downs: readonly Program[] }) {
  const mayRestart = useMayRestart(downs);
  return (
    <Row wait="down" head={downs.length === 1 ? 'Program down' : `${downs.length} programs down`}>
      {downs.map((p) => (
        <span key={p.metadata.name} className="flex flex-wrap items-center gap-2">
          <Body component="span" size="small" className="font-mono text-on-surface">
            {p.metadata.name}
          </Body>
          <MeaningTag hue="failure">Down</MeaningTag>
          {p.status?.message !== undefined && <span className="[overflow-wrap:anywhere]">{p.status.message}</span>}
          {mayRestart(p) && <RestartProgram factory={factory} program={p} />}
        </span>
      ))}
    </Row>
  );
}

/** The row of the places a harness does not trust, with Trust where a person may give it. */
function UntrustedRow({ factory }: { factory: Shown }) {
  const queryClient = useQueryClient();
  const trust = useMutation({
    mutationFn: () => trustFactory(factory.name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['factories'] }),
  });
  return (
    <Row wait="untrusted" head={factory.untrusted.length === 1 ? 'Untrusted place' : `${factory.untrusted.length} untrusted places`}>
      {factory.untrusted.map((u) => (
        <span key={`${u.harness} ${u.place}`} data-untrusted-place={u.place} className="[overflow-wrap:anywhere]">
          {u.harness} withholds {u.withheld} from{' '}
          <Body component="span" size="small" className="font-mono text-on-surface">
            {u.place}
          </Body>
          .{u.never !== null && <> {u.never}</>}
        </span>
      ))}
      {factory.untrusted.some((u) => u.never === null) && (
        <div>
          <PendingButton variant="outlined" size="small" data-trust-give pending={trust.isPending} onPress={() => trust.mutate()}>
            Trust
          </PendingButton>
        </div>
      )}
      {trust.isError && (
        <span role="alert" className={ink.failure}>
          Not trusted: {trust.error.message}
        </span>
      )}
    </Row>
  );
}

/**
 * The banner of `factory`. `programs` are its programs as read, `rulesError` why its rules file does not read (null where it does),
 * and a press of Trust trusts its places and reads the factories again.
 */
export function SettingsWaits({
  factory,
  programs,
  rulesError,
}: {
  factory: Shown;
  programs: readonly Program[] | undefined;
  rulesError: string | null;
}) {
  const downs = programs?.filter((p) => p.status?.phase === 'Down') ?? [];
  const waits = waitsOf({
    error: factory.error !== null,
    rulesRefused: rulesError !== null,
    conflicts: factory.upgrade?.conflicts.length ?? 0,
    down: downs.length,
    untrusted: factory.untrusted.length,
  });
  if (waits.length === 0) return null;
  return (
    <CutFrame hue="yours" size={24} className="w-full">
      <section aria-label="Waits on you" data-settings-waits className="flex flex-col gap-3 p-4">
        <Title component="h2" size="medium" className={ink.yours}>
          Waits on you
        </Title>
        <ul className="flex flex-col gap-3">
          {waits.map((wait) =>
            wait === 'down' ? (
              <DownRow key={wait} factory={factory.name} downs={downs} />
            ) : wait === 'untrusted' ? (
              <UntrustedRow key={wait} factory={factory} />
            ) : (
              <FileRow key={wait} wait={wait} factory={factory} rulesError={rulesError} />
            ),
          )}
        </ul>
      </section>
    </CutFrame>
  );
}
