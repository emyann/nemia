import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CatalogItem, CatalogShape, FactoryUpgradePlan } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { CutSelect, CutTextField, Pending } from '@/components/look';
import { Body, Button, Checkbox, SideSheet, Tag, Title, snackbar } from '@/components/ui/ds';
import { factoryNamesQuery, fileUpgrade, previewUpgrade } from '@/lib/api/factories';
import { CATALOGS_KEY } from '@/lib/api/catalogs';
import { catalogAddAsk } from '@/lib/catalogAdd';
import { PlanOffer } from '../factory/template/UpgradePreview';

/** The sheet stands at the window's right, as the frame's: the kit's 360 pixel floor is lifted so a phone's width holds it. */
const AT_THE_RIGHT = 'ml-auto min-w-0';

/** One section of the sheet: its heading and its lines, marked by its name for the tests. */
function Section({ name, title, tone, children }: { name: string; title: string; tone?: 'failure'; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-1" data-add-section={name}>
      <Title size="small" component="h3" className={tone === 'failure' ? 'text-failure' : undefined}>
        {title}
      </Title>
      {children}
    </section>
  );
}

/** A list of lines, each broken wherever it must so none runs past the column. */
function Lines({ lines, mono = false }: { lines: readonly string[]; mono?: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line) => (
        <Body size="medium" component="li" key={line} className={mono ? 'font-mono break-all' : 'break-words'}>
          {line}
        </Body>
      ))}
    </ul>
  );
}

/** What a plan brings, as lines: the add-ons it attaches and what they install beyond them. */
const bringsOf = (plan: FactoryUpgradePlan) => [
  ...(plan.addOns ?? []).map((move) => `Attach ${move.name}`),
  ...(plan.installs?.steps ?? []),
  ...(plan.installs?.reads ?? []),
  ...(plan.installs?.servers ?? []),
  ...(plan.installs?.roles ?? []),
];

/** Whether what a plan relies on is there: ready, missing, or checked once it is added. */
const standing = (has: boolean | undefined) => (has === undefined ? 'later' : has ? 'ready' : 'missing');

/** The words of each standing. */
const STANDING_WORDS = { ready: 'Ready', missing: 'Missing', later: 'Checked once added' } as const;

/** A suggested start said in words: when it fires, and what it sends there. */
const startWords = (spec: NonNullable<FactoryUpgradePlan['suggests']>[number]['spec']) =>
  spec.when.kind === 'time' ? `at each fire of ${spec.when.cron}` : `on each card matching ${spec.when.labelSelector}`;

/** What the plan relies on, each with its standing. */
function Relies({ plan }: { plan: FactoryUpgradePlan }) {
  return (
    <ul className="flex flex-col gap-2">
      {(plan.relies ?? []).map((one) => {
        const state = standing(one.has);
        return (
          <Body
            size="medium"
            component="li"
            key={`${one.kind}:${one.name}`}
            className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
            data-relied={one.name}
            data-has={state}
          >
            <span className="font-mono break-all">{one.name}</span>
            <Tag variant="outlined" className={state === 'missing' ? 'text-failure' : undefined}>
              {STANDING_WORDS[state]}
            </Tag>
            <span className="min-w-0 break-words text-on-surface-variant">{one.workflows.join(', ')}</span>
          </Body>
        );
      })}
    </ul>
  );
}

/** What the person chose, and the dry run of it: the factory, the name, the starts ticked and the plan the api answers for them. */
function useAddFlow(shape: CatalogShape, catalog: string, item: Pick<CatalogItem, 'kind' | 'name'>) {
  const names = useQuery(factoryNamesQuery).data;
  const [picked, setPicked] = useState('');
  const [draft, setDraft] = useState(item.name);
  const [given, setGiven] = useState(item.name);
  const [accepted, setAccepted] = useState<readonly string[]>([]);
  const factory = picked !== '' ? picked : (names?.[0] ?? '');
  const ask = catalogAddAsk(shape, catalog, item, { name: given, accepted });
  const preview = useQuery({
    queryKey: ['upgrade-plan', factory, ask],
    queryFn: () => previewUpgrade(factory, ask ?? {}),
    enabled: factory !== '' && ask !== null,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
  const tick = (start: string, checked: boolean) => setAccepted(checked ? [...accepted, start] : accepted.filter((one) => one !== start));
  return { names, factory, setPicked, draft, setDraft, commit: () => setGiven(draft.trim()), accepted, tick, ask, preview };
}

/** The plan's sections, each drawn only where the plan has something to say. */
function PlanSections({
  plan,
  accepted,
  tick,
}: {
  plan: FactoryUpgradePlan;
  accepted: readonly string[];
  tick: (start: string, checked: boolean) => void;
}) {
  const brings = bringsOf(plan);
  const runs = plan.installs?.runs ?? [];
  return (
    <>
      {plan.suggests !== undefined && plan.suggests.length > 0 && (
        <Section name="starts" title="Starts">
          <ul className="flex flex-col gap-1">
            {plan.suggests.map((start) => (
              <li key={start.name} className="min-w-0">
                <Checkbox isSelected={accepted.includes(start.name)} onChange={(checked) => tick(start.name, checked)}>
                  <span className="min-w-0 text-body-small break-words">
                    <span className="font-mono">{start.name}</span>
                    <span className="text-on-surface-variant"> {startWords(start.spec)}</span>
                  </span>
                </Checkbox>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {brings.length > 0 && (
        <Section name="brings" title="Brings">
          <Lines lines={brings} mono />
        </Section>
      )}
      {(plan.relies ?? []).length > 0 && (
        <Section name="relies" title="Relies on">
          <Relies plan={plan} />
        </Section>
      )}
      {runs.length > 0 && (
        <Section name="runs" title="Runs on your machine">
          <Lines lines={runs} mono />
        </Section>
      )}
      {plan.breaks !== undefined && plan.breaks.length > 0 && (
        <Section name="breaks" title="Would break" tone="failure">
          <Lines lines={plan.breaks} />
        </Section>
      )}
      {plan.personOnly === true && (
        <Body size="medium" component="p" data-person-only>
          A person approves this: it runs code from a catalog nobody vouched for.
        </Body>
      )}
    </>
  );
}

/**
 * The sheet that previews and files one catalog item's add to a factory: the factory to add it to, the name its workflow takes, each
 * suggested start as a checkbox, what it brings, what it relies on and what runs on the machine, all read from the api's dry run. A
 * change of factory, of name or of start asks a new dry run, and Add files only the plan of the ask shown. The board decides nothing:
 * a refusal shows the api's words. Nothing moves but the kit's sheet.
 * @param props.shape The catalog's shape.
 * @param props.catalog The catalog's name.
 * @param props.item The item to add.
 * @param props.onClose Closes the sheet.
 */
export function CatalogAddSheet({
  shape,
  catalog,
  item,
  onClose,
}: {
  shape: CatalogShape;
  catalog: string;
  item: Pick<CatalogItem, 'kind' | 'name'>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const flow = useAddFlow(shape, catalog, item);
  const { factory, ask, preview } = flow;
  const filed = useMutation({
    mutationFn: (plan: FactoryUpgradePlan) => fileUpgrade(factory, { ...ask, plan: plan.next.digest }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['factories'] }),
        queryClient.invalidateQueries({ queryKey: CATALOGS_KEY }),
      ]);
      snackbar(`${factory}: ${item.name} added`);
      onClose();
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ['upgrade-plan'] }),
  });
  const plan = preview.data;
  const current = plan !== undefined && !preview.isPlaceholderData && !preview.isFetching;
  return (
    <SideSheet variant="modal" title={`Add ${item.name}`} isOpen onClose={onClose} className={AT_THE_RIGHT}>
      <div className="flex min-w-0 flex-col gap-4" data-catalog-add-sheet>
        <Body size="small" component="p" className="text-on-surface-variant" data-add-on-note>
          Adding it files a change you approve. Runs already started keep what they have.
        </Body>
        <CutSelect
          label="Factory"
          choices={(flow.names ?? []).map((name) => ({ id: name, label: name }))}
          value={factory}
          onChange={flow.setPicked}
          placeholder={flow.names === undefined ? 'Reading' : 'No factory'}
        />
        {item.kind === 'workflow' && (
          <CutTextField
            label="Name"
            value={flow.draft}
            onChange={flow.setDraft}
            onBlur={flow.commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') flow.commit();
            }}
            className="min-w-0"
          />
        )}
        {preview.isFetching && (
          <div className="flex items-center gap-2" data-add-on-reading>
            <Pending />
            <Body size="medium" component="span">
              Reading what it changes
            </Body>
          </div>
        )}
        {preview.isError && <Refusal error={preview.error} not="Not previewed" />}
        {filed.isError && <Refusal error={filed.error} not="Not filed" />}
        {plan !== undefined && (
          <div className="flex min-w-0 flex-col gap-4" data-upgrade-plan>
            <PlanSections plan={plan} accepted={flow.accepted} tick={flow.tick} />
          </div>
        )}
        <div className="flex flex-wrap items-end justify-between gap-3">
          {current ? <PlanOffer plan={plan} press={() => filed.mutate(plan)} pending={filed.isPending} label="Add" /> : <span />}
          <Button variant="outlined" onPress={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </SideSheet>
  );
}
