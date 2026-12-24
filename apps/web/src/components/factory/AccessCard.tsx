/**
 * A factory's access mode, a card of its settings: Watch records a call no role grants and allows it, Enforce blocks it (403) and
 * records it. Choosing Enforce first runs the api's dry run and shows, in a dialog, each call that would be refused from then on, by
 * agent, step or program, each offered as a rule to add (`UngrantedCalls`); it warns and never blocks. Choosing Watch is made at once.
 * A refusal of either is shown in the api's words. It links the noted calls and the roles.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { Refusal } from '@/components/gate/Ask';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, CutPress, PendingLine, RadioTile, RadioTileGroup, RankTag, Reading, ReadingLines, TextLink } from '@/components/look';
import { Body, Button, Card, CardContent, IconButton, ModalDialog, Title } from '@/components/ui/ds';
import { setAccess, type Factory } from '@/lib/api/factories';
import { clusterRoleBindingsQuery, clusterRolesQuery, roleBindingsQuery, rolesQuery } from '@/lib/api/roles';
import { CUT_MODAL } from '@/lib/classes';
import { rankOn } from '@/lib/rank';
import { heldBindingOf, heldRoleOf } from '@/lib/roles';
import { ACCESS_WORDS } from '@/lib/words';
import { UngrantedCalls } from '../role/UngrantedCalls';

/** The calls the switch would refuse, with the offers to add a rule for each, read against the roles and bindings of the factory. */
function Calls({ factory, rows }: { factory: string; rows: Parameters<typeof UngrantedCalls>[0]['rows'] }) {
  const own = useQuery({ ...rolesQuery(factory), select: (items) => items.map(heldRoleOf) });
  const cluster = useQuery({ ...clusterRolesQuery, select: (items) => items.map(heldRoleOf) });
  const ownBindings = useQuery({ ...roleBindingsQuery(factory), select: (items) => items.map(heldBindingOf) });
  const clusterBindings = useQuery({ ...clusterRoleBindingsQuery, select: (items) => items.map(heldBindingOf) });
  if (rows.length === 0)
    return (
      <Body size="medium" data-access-none colorRole="on-surface-variant">
        Nothing would be blocked.
      </Body>
    );
  const reads = [own, cluster, ownBindings, clusterBindings];
  const unread = reads.find((read) => read.data === undefined && read.isError);
  const waiting = reads.some((read) => read.data === undefined);
  return (
    <div className="flex flex-col gap-3">
      <Body size="medium" data-access-warning>
        Would be blocked. Add a role rule, or enforce anyway.
      </Body>
      {unread ? (
        <ReadTrouble what="the roles" error={unread.error} />
      ) : waiting ? (
        <Reading label="Reading roles…">
          <Body size="medium" component="div">
            <ReadingLines widths={['w-2/3', 'w-full', 'w-1/2']} className="gap-3" />
          </Body>
        </Reading>
      ) : (
        <UngrantedCalls
          rows={rows}
          roles={[...(own.data ?? []), ...(cluster.data ?? [])]}
          bindings={[...(ownBindings.data ?? []), ...(clusterBindings.data ?? [])]}
          atStore={false}
        />
      )}
    </div>
  );
}

type Dry = ReturnType<typeof useMutation<Awaited<ReturnType<typeof setAccess>>, Error, void>>;
type Switch = ReturnType<typeof useMutation<Awaited<ReturnType<typeof setAccess>>, Error, Factory['access']>>;

/** The dialog that asks before Enforce: the dry run's calls, each offered as a rule, and Enforce or Not now. */
function EnforceDialog({
  factory,
  asking,
  close,
  preview,
  switched,
}: {
  factory: string;
  asking: boolean;
  close: () => void;
  preview: Dry;
  switched: Switch;
}) {
  return (
    <ModalDialog isOpen={asking} onClose={close} title={`Enforce access in ${factory}`} className={CUT_MODAL}>
      {asking && (
        <CutFrame size={24} className="w-[920px] max-w-full">
          <div data-access-dialog className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-4">
              <Title size="medium" component="h2" className="m-0">
                Enforce access?
              </Title>
              <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={close} className="shrink-0" />
            </div>
            {preview.isError ? (
              <Refusal error={preview.error} not="Not read" />
            ) : preview.data === undefined ? (
              <PendingLine at="now">Reading calls…</PendingLine>
            ) : (
              <Calls factory={factory} rows={preview.data.refused} />
            )}
            {switched.isError && <Refusal error={switched.error} not="Not switched" />}
            <div className="flex flex-wrap items-center gap-2">
              <CutPress data-access-confirm pending={switched.isPending} onPress={() => switched.mutate('refuse')}>
                Enforce
              </CutPress>
              <Button variant="outlined" data-access-cancel onPress={close}>
                Not now
              </Button>
            </div>
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}

/**
 * The access card of `factory`, marked `data-factory-access-section` with its name, with its two tiles and its dialog. While a
 * switch or its dry run is out the tile asked for waits, and the one chosen stays the api's last answer: it never says a factory is
 * enforced before it is.
 */
export function AccessCard({ factory }: { factory: Pick<Factory, 'name' | 'access'> }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const switched = useMutation({
    mutationFn: (mode: Factory['access']) => setAccess(factory.name, mode, false),
    onSuccess: async () => {
      setAsking(false);
      await queryClient.invalidateQueries({ queryKey: ['factories'] });
    },
  });
  const preview = useMutation({ mutationFn: () => setAccess(factory.name, 'refuse', true) });
  const close = () => setAsking(false);
  const asked = switched.isPending ? switched.variables : preview.isPending ? 'refuse' : null;
  return (
    <Card variant="outlined" data-factory-access-section={factory.name} data-access-mode={factory.access} classNames={{ content: 'gap-3' }}>
      <CardContent
        headline={
          <Title size="medium" component="h2">
            Access <RankTag {...rankOn('access', factory.access)}>{ACCESS_WORDS[factory.access]}</RankTag>
          </Title>
        }
        supportingText="When no role allows a call:"
        classNames={{ header: 'mb-0' }}
      />
      <RadioTileGroup
        aria-label="Access"
        value={factory.access}
        pending={asked !== null}
        onChange={(mode) => {
          switched.reset();
          if (mode === 'refuse' && factory.access !== 'refuse') {
            preview.reset();
            preview.mutate();
            setAsking(true);
          } else if (mode === 'record' && factory.access !== 'record') switched.mutate('record');
        }}
      >
        <RadioTile
          value="record"
          rank={rankOn('access', 'record')}
          title={ACCESS_WORDS.record}
          description="Allowed and noted."
          pending={asked === 'record'}
        />
        <RadioTile
          value="refuse"
          rank={rankOn('access', 'refuse')}
          title={ACCESS_WORDS.refuse}
          description="Blocked and noted."
          pending={asked === 'refuse'}
        />
      </RadioTileGroup>
      {!asking && switched.isError && <Refusal error={switched.error} not="Not switched" />}
      <Body component="p" size="medium" className="flex flex-wrap gap-x-4">
        <TextLink to="/factories/$factory/roles" params={{ factory: factory.name }} hash="noted-calls">
          Noted calls
        </TextLink>
        <TextLink to="/factories/$factory/roles" params={{ factory: factory.name }}>
          Roles
        </TextLink>
      </Body>
      <EnforceDialog factory={factory.name} asking={asking} close={close} preview={preview} switched={switched} />
    </Card>
  );
}
