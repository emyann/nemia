/**
 * A factory made from a template a catalog lists: previewed, then filed by exactly the plan the api answered. `useCatalogPlan` asks the dry
 * run and files its digest; `CatalogPlan` draws, under the form that asked, the plan with its Create factory press, or the refusal in the
 * plan's place with its ways out, each of which previews again and never files. The board decides nothing of a plan. The plan rises and the
 * refusal opens once from the press that asked, and each goes as it is answered or as what it was asked of changes; under reduced motion
 * each is drawn at once.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { type Args, DRY_RUN_ALL, type FactoryAddPlan } from 'objects';
import { CutPress, TrustTag } from '@/components/look';
import { RefusalBox } from '@/components/remedy/RefusalBox';
import { Moving, MovingGroup } from 'ui/parts';
import { Body } from 'ui/ds';
import { focusRing } from 'ui/ds/utils';
import { makePlanned, previewFactory, type PlannedMake } from '@/lib/api/factories';
import { WriteRefusal } from '@/lib/api/read';
import { rereadCatalogs } from '@/lib/catalogsReread';
import { type MadeFrom, refusalPlaceOf } from '@/lib/factoryForm';
import { listPicked, type Picked, refusalOf, type Remake } from '@/lib/refusal';
import { InstallsPart, Lines, Part, PersonOnly } from './template/UpgradePreview';

/**
 * Where the form says `error`, what a create or its preview was refused with: what the api answered, or that nothing did.
 * @param error What the write was rejected with.
 * @param from What the factory was to be made from.
 */
export const placeOf = (error: Error, from: MadeFrom) =>
  refusalPlaceOf({
    status: error instanceof WriteRefusal ? error.status : null,
    reason: error instanceof WriteRefusal ? error.reason : null,
    fields: error instanceof WriteRefusal ? error.causes.flatMap((cause) => (cause.field === undefined ? [] : [cause.field])) : [],
    from,
  });

/**
 * Reads the factories again once one is made, and the store's readiness beside them, which nobody waits on.
 * @param client The board's query client.
 */
export const rereadFactories = async (client: QueryClient) => {
  await client.invalidateQueries({ queryKey: ['factories'] });
  void client.invalidateQueries({ queryKey: ['readiness'] });
};

/** What asked a preview: the form's press, or a way out of a refusal, whose press goes with it. */
type AskedBy = 'press' | 'fix';

/** What was last refused, a preview or a filing, with the make it answers. */
type Refused = { readonly make: PlannedMake; readonly of: 'preview' | 'filing'; readonly error: Error };

/** How the page previews `make` again with what a way out changes of it: the settings alone, the rest being the form's own. */
const remadeOf = (make: PlannedMake, preview: (make: PlannedMake) => void, out: boolean) => {
  const { name, template, sets } = make;
  const given: Args = { name, template, dryRun: DRY_RUN_ALL, ...(sets.length === 0 ? {} : { sets }) };
  return {
    command: 'factory add',
    keys: ['sets'],
    holds: ['name', 'template', 'dryRun'],
    given,
    make: (picked: readonly Picked[]) => preview({ ...make, sets: listPicked(sets, picked, 'sets') }),
    out,
  } satisfies Remake;
};

/**
 * The preview and the filing of a factory made from a catalog's template. The settings are the form's, told those a way out gave
 * (`onSets`). A filing refused in the plan's place drops the plan, so the person previews again. What answers a press takes the focus of
 * the press that went, by `line`.
 * @param name The factory's name, as typed.
 * @param onMade Told the factory's name once it is filed and the factories are read again, unless the person has left the form.
 * @param onNameRefused Called when a refusal is the name's, which the form says under it.
 * @param onSets Told the `--set` words a way out previews with, for the form's fields to hold.
 */
export function useCatalogPlan(
  name: string,
  onMade: (name: string) => void,
  onNameRefused: () => void,
  onSets: (sets: readonly string[]) => void,
) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState<{ make: PlannedMake; plan: FactoryAddPlan } | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [arrived, setArrived] = useState(0);
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (arrived > 0) line.current?.focus();
  }, [arrived]);
  const refuse = (what: Refused) => {
    setRefused(what);
    if (placeOf(what.error, 'catalog') === 'name') return onNameRefused();
    setAnswer(null);
    setArrived((n) => n + 1);
  };
  const preview = useMutation({
    mutationFn: ({ make }: { make: PlannedMake; by: AskedBy }) => previewFactory(make),
    onMutate: ({ by }) => {
      if (by !== 'fix') setRefused(null);
    },
    onSuccess: (plan, { make }) => {
      setRefused(null);
      setAnswer({ make, plan });
      setArrived((n) => n + 1);
    },
    onError: (error, { make }) => refuse({ make, of: 'preview', error }),
  });
  const filed = useMutation({
    mutationFn: ({ make, plan }: { make: PlannedMake; plan: FactoryAddPlan }) => makePlanned(make, plan.digest),
    onMutate: () => setRefused(null),
    onSuccess: async (_made, { make }) => {
      await rereadFactories(queryClient);
      rereadCatalogs(queryClient, make.name);
    },
    onError: (error, { make }) => refuse({ make, of: 'filing', error }),
  });
  const pressing = preview.isPending && preview.variables.by === 'fix';
  const drop = () => {
    setAnswer(null);
    setRefused(null);
  };
  return {
    line,
    preview: (template: string, sets: readonly string[]) => preview.mutate({ make: { name: name.trim(), template, sets }, by: 'press' }),
    reading: preview.isPending && !pressing,
    out: preview.isPending || filed.isPending,
    refused: refused && {
      place: placeOf(refused.error, 'catalog'),
      words: refused.error.message,
      of: refused.of,
      factory: refused.make.name,
      refusal: refusalOf(
        refused.error,
        remadeOf(
          refused.make,
          (make) => {
            onSets(make.sets);
            preview.mutate({ make, by: 'fix' });
          },
          pressing,
        ),
      ),
    },
    plan: answer?.plan ?? null,
    file: () => {
      if (answer !== null) filed.mutate(answer, { onSuccess: () => onMade(answer.make.name) });
    },
    filing: filed.isPending,
    drop,
    dropPlan: () => {
      setAnswer(null);
      if (refused !== null && placeOf(refused.error, 'catalog') !== 'name') setRefused(null);
    },
  };
}

/** The template a plan makes the factory from: its name with its catalog, its version, the commit it is pinned to and the trust label. */
function From({ plan: { template, trust } }: { plan: FactoryAddPlan }) {
  return (
    <Body size="medium" component="p" className="m-0 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-mono break-all">{template.source}</span>
      <span className="font-mono">{template.version}</span>
      {template.from !== undefined && (
        <span className="text-on-surface-variant">
          at <span className="font-mono">{template.from.commit.slice(0, 7)}</span>
        </span>
      )}
      {trust !== undefined && <TrustTag trust={trust} />}
    </Body>
  );
}

/**
 * The refusal in the plan's place, or the plan with the press that files it. It stands outside the form: a refusal's ways out are forms of
 * their own.
 * @param props.planned The preview and the filing it draws (`useCatalogPlan`).
 */
export function CatalogPlan({ planned }: { planned: ReturnType<typeof useCatalogPlan> }) {
  const { line, plan } = planned;
  const refused = planned.refused?.place === 'plan' ? planned.refused : null;
  const addOns = plan?.template.addOns ?? [];
  return (
    <>
      <div {...(refused === null ? {} : { ref: line })} tabIndex={-1} className={focusRing({ className: 'min-w-0 empty:hidden' })}>
        <RefusalBox
          refusal={refused?.refusal ?? null}
          not={refused?.of === 'filing' ? 'Not created' : 'Not previewed'}
          of="factory"
          namespace={refused?.factory ?? ''}
          onDone={() => undefined}
        />
      </div>
      <MovingGroup>
        {plan !== null && (
          <Moving key="plan" moved="card" className="flex min-w-0 flex-col gap-4" data-factory-plan>
            <div ref={line} tabIndex={-1} className={focusRing({ className: 'min-w-0' })} data-plan-template>
              <From plan={plan} />
            </div>
            {addOns.length > 0 && (
              <Part name="addons" title="Add-ons">
                <Lines lines={addOns.map((one) => `${one.name} ${one.version}`)} mono />
              </Part>
            )}
            <InstallsPart installs={plan.installs} />
            {plan.personOnly === true && <PersonOnly />}
            <div>
              <CutPress pending={planned.filing} onPress={planned.file}>
                Create factory
              </CutPress>
            </div>
          </Moving>
        )}
      </MovingGroup>
    </>
  );
}
