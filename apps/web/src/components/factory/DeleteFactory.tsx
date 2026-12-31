/**
 * The delete of a factory, the last card of its General settings: Delete…, which grows where it stands into its question — what goes and
 * what stays, what becomes of the files (`FilesFate`, kept unless asked), and, while runs are not finished, their names and whether they
 * are cancelled first, without which Delete waits. The api answers at once and the daemon goes on, so the surface then says how far it is
 * and what it waits on, read each second (`factoryDeletionQuery`), whoever closes it. Once nothing of the factory is left its page has none
 * to show, and says what the delete kept and left in its place (`GoneFactory`).
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FactoryDeletion, filesWords, productsFateOf } from 'objects';
import { PendingButton, PendingLine } from '@/components/look';
import { Refusal } from 'ui/parts';
import { Body, Button, Card, CardContent, Checkbox, GrowSurface, GrowTrigger, Title } from 'ui/ds';
import { deleteFactory, factoryDeletionQuery, factoryStorageQuery, type Factory } from '@/lib/api/factories';
import { openRunsQuery } from '@/lib/api/runs';
import { FilesFate } from '../run/FilesFate';

/** `n` runs, in words. */
const runsWords = (n: number) => `${n} ${n === 1 ? 'run' : 'runs'}`;

/** The most runs a list here names: the Runs page lists them all. */
const NAMED = 5;

/** How many runs of the `of` there are a list does not name, as its last row; none where it names them all. */
function MoreRuns({ of }: { of: number }) {
  return of > NAMED ? (
    <Body component="li" size="small" colorRole="on-surface-variant">
      and {of - NAMED} more
    </Body>
  ) : null;
}

/** The runs of the factory that are not finished, named, and whether they are cancelled first. */
function Unfinished({
  runs,
  cancel,
  onChange,
  isDisabled,
}: {
  runs: readonly string[];
  cancel: boolean;
  onChange: (cancel: boolean) => void;
  isDisabled: boolean;
}) {
  return (
    <div data-delete-unfinished={runs.length} className="flex min-w-0 flex-col gap-2 border border-outline-variant px-3 py-2">
      <Body size="small" component="p" className="font-medium">
        {runsWords(runs.length)} not finished
      </Body>
      <ul className="m-0 list-none space-y-1 p-0">
        {runs.slice(0, NAMED).map((run) => (
          <Body key={run} component="li" size="small" colorRole="on-surface-variant" className="font-mono break-all">
            {run}
          </Body>
        ))}
        <MoreRuns of={runs.length} />
      </ul>
      <Checkbox isSelected={cancel} onChange={onChange} isDisabled={isDisabled}>
        Cancel them first
      </Checkbox>
    </div>
  );
}

/** The question: what goes, what becomes of the files, the runs in the way, then Cancel and Delete. */
function Question({ name, onCancel }: { name: string; onCancel: () => void }) {
  const queryClient = useQueryClient();
  const [fate, setFate] = useState(productsFateOf('Factory', null));
  const [cancel, setCancel] = useState(false);
  const { data: storage } = useQuery(factoryStorageQuery(name));
  const { data: open } = useQuery(openRunsQuery(name));
  const runs = open === undefined ? [] : [...open.waiting, ...open.inFlight, ...open.onParts].map((run) => run.id);
  const ask = useMutation({
    mutationFn: () => deleteFactory(name, fate, cancel),
    onSuccess: async (deletion) => {
      queryClient.setQueryData(factoryDeletionQuery(name).queryKey, deletion);
      await queryClient.invalidateQueries({ queryKey: ['factories'] });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: openRunsQuery(name).queryKey }),
  });
  return (
    <div data-delete-factory={name} className="flex min-w-0 flex-col gap-4">
      <Body size="small" component="p" colorRole="on-surface-variant">
        Its runs go, with their logs and transcripts, then its settings and secrets. Branches stay.
      </Body>
      <FilesFate of="Factory" held={storage?.products} fate={fate} onChange={setFate} isDisabled={ask.isPending} />
      {runs.length > 0 && <Unfinished runs={runs} cancel={cancel} onChange={setCancel} isDisabled={ask.isPending} />}
      {ask.isError && (
        <div role="alert" data-delete-refused>
          <Refusal error={ask.error} not="Not deleted" />
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outlined" onPress={onCancel} isDisabled={ask.isPending}>
          Cancel
        </Button>
        <PendingButton
          pending={ask.isPending}
          variant="tonal"
          color="error"
          isDisabled={runs.length > 0 && !cancel}
          onPress={() => ask.mutate()}
        >
          Delete
        </PendingButton>
      </div>
    </div>
  );
}

/** How far the delete is: the runs left, and each it waits on with why. */
function Progress({ deletion: { runs, waiting, message }, onClose }: { deletion: FactoryDeletion; onClose: () => void }) {
  return (
    <div data-delete-progress={runs.left} className="flex min-w-0 flex-col gap-4">
      <PendingLine at="now">{runs.left === 0 ? 'Deleting…' : `Deleting… ${runsWords(runs.left)} left`}</PendingLine>
      {waiting.length > 0 && (
        <ul className="m-0 list-none space-y-2 p-0">
          {waiting.slice(0, NAMED).map(({ run, why }) => (
            <Body key={run} component="li" size="small" data-delete-waits={run} className="break-words">
              <span className="block font-mono break-all">{run}</span>
              <span className="text-on-surface-variant">{why}</span>
            </Body>
          ))}
          <MoreRuns of={waiting.length} />
        </ul>
      )}
      {message !== undefined && (
        <Body size="small" component="p" data-delete-stopped className="break-words">
          Stopped, trying again: {message}
        </Body>
      )}
      <Body size="small" component="p" colorRole="on-surface-variant">
        It goes on if you leave.
      </Body>
      <div className="flex justify-end">
        <Button variant="outlined" onPress={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}

/**
 * The card of `factory`, none for the default factory, which is never deleted.
 * @param props.factory The factory: its name, whether it is the default one, and whether its delete is under way.
 */
export function DeleteFactory({ factory }: { factory: Pick<Factory, 'name' | 'default' | 'deleting'> }) {
  return factory.default ? null : <DeleteCard name={factory.name} deleting={factory.deleting} />;
}

/** The card, with its press and what it grows into. */
function DeleteCard({ name, deleting }: { name: string; deleting: boolean }) {
  const [isOpen, setOpen] = useState(false);
  const { data: deletion } = useQuery({ ...factoryDeletionQuery(name), enabled: deleting });
  const underway = deletion?.state === 'removing' ? deletion : null;
  return (
    <Card variant="outlined" data-factory-delete={name} classNames={{ content: 'gap-3' }}>
      <CardContent
        headline={
          <Title size="medium" component="h2">
            Delete
          </Title>
        }
        supportingText="The factory and its runs."
        classNames={{ header: 'mb-0' }}
      />
      <div>
        <GrowTrigger isOpen={isOpen} onOpenChange={setOpen}>
          <Button variant="outlined" color="error">
            {deleting ? 'Deleting…' : 'Delete…'}
          </Button>
          <GrowSurface
            head="title"
            title={`Delete ${name}`}
            className="w-[min(28rem,calc(100vw-2rem))]"
            classNames={{ title: 'break-words' }}
          >
            {underway ? (
              <Progress deletion={underway} onClose={() => setOpen(false)} />
            ) : (
              <Question name={name} onCancel={() => setOpen(false)} />
            )}
          </GrowSurface>
        </GrowTrigger>
      </div>
    </Card>
  );
}

/** What a delete that is over kept and left, in its runs, its files and its transcripts. */
function Over({ deletion: { name, runs, kept, keptIn, keptLine, transcripts } }: { deletion: FactoryDeletion }) {
  return (
    <div data-factory-deleted={name} className="flex min-w-0 flex-col gap-3">
      <Body component="p" size="medium">
        {name} was deleted, with {runsWords(runs.removed)}.
      </Body>
      {keptIn !== undefined && (
        <Body component="p" size="medium" colorRole="on-surface-variant">
          Kept: {filesWords({ count: kept.files, size: kept.bytes })}, listed in {keptIn} for whoever may read files there.
          <Body component="span" size="small" className="block font-mono break-all">
            {keptLine}
          </Body>
        </Body>
      )}
      {transcripts.left > 0 && (
        <Body component="p" size="medium" colorRole="on-surface-variant">
          {transcripts.left === 1 ? 'A transcript stays where it was:' : `${transcripts.left} transcripts stay where they were:`}
          {transcripts.folders.map((folder) => (
            <Body key={folder} component="span" size="small" className="block font-mono break-all">
              {folder}
            </Body>
          ))}
        </Body>
      )}
    </div>
  );
}

/**
 * What the page of a name no factory has says: what its delete kept and left, where the board saw it deleted, else that there is none.
 * @param props.name The name asked for.
 */
export function GoneFactory({ name }: { name: string }) {
  const { data: deletion } = useQuery({ ...factoryDeletionQuery(name), enabled: ({ state }) => state.data?.state === 'removing' });
  return deletion?.state === 'removed' ? (
    <Over deletion={deletion} />
  ) : (
    <Body component="p" size="medium" data-no-factory={name} className="text-on-surface-variant">
      No factory named {name}.
    </Body>
  );
}
