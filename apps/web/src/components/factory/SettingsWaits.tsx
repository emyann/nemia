/**
 * What waits on the person, above a factory's tabs: its own file that does not read, its rules that do not read, an upgrade's conflicts,
 * a program that is Down and a place a harness does not trust, one row each in the order of what it stops (`waitsOf`). Draws nothing
 * where nothing waits.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Program } from 'objects';
import { CutFrame, MeaningTag, TextLink } from '@/components/look';
import { Button } from '@/components/ui/ds';
import { trustFactory, type Factory } from '@/lib/api/factories';
import { waitsOf, type SettingsWait } from '@/lib/factorySettings';
import { ink } from '@/lib/meaning';

/** One row of the banner: what waits, marked `data-wait` with its kind, and what a person can do. */
function Row({ wait, head, children }: { wait: SettingsWait; head: string; children?: React.ReactNode }) {
  return (
    <li data-wait={wait} className="flex min-w-0 flex-col gap-1">
      <span className="text-title-small">{head}</span>
      {children !== undefined && <div className="flex min-w-0 flex-col gap-1 text-body-medium text-on-surface-variant">{children}</div>}
    </li>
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
  factory: Pick<Factory, 'name' | 'error' | 'upgrade' | 'untrusted'>;
  programs: readonly Program[] | undefined;
  rulesError: string | null;
}) {
  const queryClient = useQueryClient();
  const trust = useMutation({
    mutationFn: () => trustFactory(factory.name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['factories'] }),
  });
  const downs = programs?.filter((p) => p.status?.phase === 'Down') ?? [];
  const conflicts = factory.upgrade?.conflicts ?? [];
  const waits = waitsOf({
    error: factory.error !== null,
    rulesRefused: rulesError !== null,
    conflicts: conflicts.length,
    down: downs.length,
    untrusted: factory.untrusted.length,
  });
  if (waits.length === 0) return null;
  return (
    <CutFrame hue="yours" size={24} className="w-full">
      <section aria-label="Waits on you" data-settings-waits className="flex flex-col gap-3 p-4">
        <h2 className={`text-title-medium ${ink.yours}`}>Waits on you</h2>
        <ul className="flex flex-col gap-3">
          {waits.map((wait) =>
            wait === 'error' ? (
              <Row key={wait} wait={wait} head="This factory's file does not read">
                <span className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>{factory.error}</span>
              </Row>
            ) : wait === 'rules' ? (
              <Row key={wait} wait={wait} head="The rules file does not read, so no run starts here">
                <span className={`font-mono text-body-small break-words whitespace-pre-wrap ${ink.failure}`}>{rulesError}</span>
                <TextLink to="/factories/$factory/settings" params={{ factory: factory.name }} search={{ tab: 'rules' }}>
                  Open the rules
                </TextLink>
              </Row>
            ) : wait === 'conflicts' ? (
              <Row
                key={wait}
                wait={wait}
                head={`The upgrade to ${factory.upgrade?.to ?? ''} has conflicts in ${conflicts.length} ${conflicts.length === 1 ? 'file' : 'files'}`}
              >
                {conflicts.map((c) => (
                  <span key={c.at} data-wait-conflict={c.at} className="font-mono text-body-small [overflow-wrap:anywhere]">
                    {c.at}
                    {c.proposal !== null && (
                      <>
                        {' '}
                        <TextLink to="/factories/$factory/proposals/$name" params={{ factory: factory.name, name: c.proposal.name }}>
                          Its proposal
                        </TextLink>
                      </>
                    )}
                  </span>
                ))}
              </Row>
            ) : wait === 'down' ? (
              <Row key={wait} wait={wait} head={downs.length === 1 ? 'A program is down' : `${downs.length} programs are down`}>
                {downs.map((p) => (
                  <span key={p.metadata.name} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-body-small text-on-surface">{p.metadata.name}</span>
                    <MeaningTag hue="failure">Down</MeaningTag>
                    {p.status?.message !== undefined && <span className="[overflow-wrap:anywhere]">{p.status.message}</span>}
                  </span>
                ))}
              </Row>
            ) : (
              <Row
                key={wait}
                wait={wait}
                head={factory.untrusted.length === 1 ? 'A place is not trusted' : `${factory.untrusted.length} places are not trusted`}
              >
                {factory.untrusted.map((u) => (
                  <span key={`${u.harness} ${u.place}`} data-untrusted-place={u.place} className="[overflow-wrap:anywhere]">
                    <span className="font-mono text-body-small text-on-surface">{u.place}</span> is not trusted for {u.harness}. Withheld:{' '}
                    {u.withheld}.{u.never !== null && <> {u.never}</>}
                  </span>
                ))}
                {factory.untrusted.some((u) => u.never === null) && (
                  <div>
                    <Button variant="outlined" size="small" data-trust-give isDisabled={trust.isPending} onPress={() => trust.mutate()}>
                      Trust
                    </Button>
                  </div>
                )}
                {trust.isError && (
                  <span role="alert" className={ink.failure}>
                    Not trusted: {trust.error.message}
                  </span>
                )}
              </Row>
            ),
          )}
        </ul>
      </section>
    </CutFrame>
  );
}
