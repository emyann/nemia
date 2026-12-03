/**
 * A factory's access mode, in its settings: what it does with a call no role grants — records it, as every factory starts out, or
 * refuses it (403). The person switches it. Switching to refuse first runs the api's dry run and shows, in a dialog, each call from the
 * ungranted records that would be refused from then on, by agent, step or program, each offered as a rule to add (`UngrantedCalls`);
 * the switch warns and never blocks, so Refuse is pressed whatever the list holds. Switching back to record is made at once. A refusal
 * of either is shown in the api's words.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress } from '@/components/look';
import { Body, Button, IconButton, ModalDialog, Title } from '@/components/ui/ds';
import { setAccess, type Factory } from '@/lib/api/factories';
import { clusterRoleBindingsQuery, clusterRolesQuery, roleBindingsQuery, rolesQuery } from '@/lib/api/roles';
import { CUT_MODAL } from '@/lib/classes';
import { heldBindingOf, heldRoleOf } from '@/lib/roles';
import { UngrantedCalls } from '../role/UngrantedCalls';

/** What each mode does, in words. */
const SAID = {
  record: 'Records calls no role grants: they are answered, and kept among the calls no role granted.',
  refuse: 'Refuses calls no role grants: they are answered 403, and kept among the calls no role granted.',
} as const;

/** The calls the switch would refuse, with the offers to add a rule for each, read against the roles and bindings of the factory. */
function Calls({ factory, rows }: { factory: string; rows: Parameters<typeof UngrantedCalls>[0]['rows'] }) {
  const own = useQuery({ ...rolesQuery(factory), select: (items) => items.map(heldRoleOf) });
  const cluster = useQuery({ ...clusterRolesQuery, select: (items) => items.map(heldRoleOf) });
  const ownBindings = useQuery({ ...roleBindingsQuery(factory), select: (items) => items.map(heldBindingOf) });
  const clusterBindings = useQuery({ ...clusterRoleBindingsQuery, select: (items) => items.map(heldBindingOf) });
  if (rows.length === 0)
    return (
      <Body size="medium" data-access-none colorRole="on-surface-variant">
        No call would be refused: every call the factory's team has made is granted by a role.
      </Body>
    );
  const waiting = [own, cluster, ownBindings, clusterBindings].some((read) => read.data === undefined);
  return (
    <div className="flex flex-col gap-3">
      <Body size="medium" data-access-warning>
        These calls are granted by no role, and would be refused. Add a rule for each the factory's team needs, or switch anyway.
      </Body>
      {waiting ? (
        <Body size="small" colorRole="on-surface-variant">
          Reading the roles…
        </Body>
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

/** The access mode of `factory`, marked `data-factory-access-section` with its name, with the switch and its dialog. */
export function FactoryAccess({ factory }: { factory: Pick<Factory, 'name' | 'access'> }) {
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
  const toRefuse = factory.access === 'record';
  return (
    <section data-factory-access-section={factory.name} data-access-mode={factory.access} className="flex flex-col gap-3">
      <Title size="medium" component="h2">
        Access
      </Title>
      <Body size="medium" data-access-said colorRole="on-surface-variant">
        {SAID[factory.access]} Only you switch it.
      </Body>
      <div className="flex flex-wrap items-center gap-2">
        <CutPress
          data-access-switch={toRefuse ? 'refuse' : 'record'}
          pending={switched.isPending || preview.isPending}
          onPress={() => {
            switched.reset();
            if (!toRefuse) return switched.mutate('record');
            preview.reset();
            preview.mutate();
            setAsking(true);
          }}
        >
          {toRefuse ? 'Switch to refuse' : 'Switch to record'}
        </CutPress>
      </div>
      {!asking && switched.isError && <Refusal error={switched.error} not="Not switched" />}
      <ModalDialog isOpen={asking} onClose={close} title={`Refuse calls no role grants in ${factory.name}`} className={CUT_MODAL}>
        {asking && (
          <CutFrame size={24} className="w-[920px] max-w-full">
            <div data-access-dialog className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
              <div className="flex items-center justify-between gap-4">
                <Title size="medium" component="h2" className="m-0">
                  Refuse calls no role grants in {factory.name}?
                </Title>
                <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={close} className="shrink-0" />
              </div>
              {preview.isError ? (
                <Refusal error={preview.error} not="Not read" />
              ) : preview.data === undefined ? (
                <Body size="medium" colorRole="on-surface-variant">
                  Reading the calls that would be refused…
                </Body>
              ) : (
                <Calls factory={factory.name} rows={preview.data.refused} />
              )}
              {switched.isError && <Refusal error={switched.error} not="Not switched" />}
              <div className="flex flex-wrap items-center gap-2">
                <CutPress data-access-confirm pending={switched.isPending} onPress={() => switched.mutate('refuse')}>
                  Refuse
                </CutPress>
                <Button variant="outlined" data-access-cancel onPress={close}>
                  Not now
                </Button>
              </div>
            </div>
          </CutFrame>
        )}
      </ModalDialog>
    </section>
  );
}
