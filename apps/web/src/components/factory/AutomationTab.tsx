/**
 * A factory's Automation tab: two cards kept apart. Triggers start a workflow when a card is given its labels, a table of the labels, the
 * workflow it starts, who keeps it (its template or this factory) and what it does now (`triggerNow`); Schedules start a workflow at
 * set times, listed the same way with the next fire, the last run and a refused fire. Each card has its own Add (`AddTrigger`,
 * `AddSchedule`); a trigger of the factory's own and every schedule keep a Remove, and nothing is edited in place. Both read one list,
 * the factory's triggers (a schedule is a trigger of the time kind). Wide, a row is columns under a head row; narrow, its cells stack,
 * each with its own label. Nothing moves.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ellipsis } from 'lucide-react';
import type { Trigger } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Glyph, type GlyphName, Reading, ReadingLines, TextLink } from '@/components/look';
import { Body, Button, Card, IconButton, Label, Menu, Tag, Title } from '@/components/ui/ds';
import { factoryTriggersQuery, type Factory } from '@/lib/api/factories';
import { schedules, triggers } from '@/lib/api/objects';
import { selectorTerms, triggerNow } from '@/lib/automation';
import { workflowLink } from '@/lib/factoryAddress';
import { ink } from '@/lib/meaning';
import { fireWord } from '@/lib/schedules';
import { cronWords, quotaWords } from '@/lib/triggers';
import { useNow } from '@/lib/useNow';
import { AddSchedule } from './AddSchedule';
import { AddTrigger } from './AddTrigger';

const TRIGGER_ROW =
  'grid grid-cols-1 gap-x-4 gap-y-2 @3xl/page:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,7rem)_minmax(0,8rem)_2rem]';

/** A cell of a row: its label, shown while the row is stacked and read aloud where it sits under the head row. */
function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className ?? ''}`}>
      <Label size="small" component="span" className="text-on-surface-variant @3xl/page:sr-only">
        {label}
      </Label>
      {children}
    </div>
  );
}

/** The head row of a table, drawn where its rows are columns. */
function Head({ columns }: { columns: readonly string[] }) {
  return (
    <div aria-hidden="true" className={`hidden px-3 ${TRIGGER_ROW} @3xl/page:grid`}>
      {columns.map((one) => (
        <Label key={one} size="small" component="span" className="text-on-surface-variant">
          {one}
        </Label>
      ))}
      <span />
    </div>
  );
}

/** The ⋯ of a row, holding its Remove, or nothing where the row cannot be removed. */
function RowMenu({ name, onRemove, pending }: { name: string; onRemove: () => void; pending: boolean }) {
  return (
    <div className="absolute right-2 top-2 @3xl/page:static">
      <Menu
        placement="bottom end"
        triggerButton={
          <IconButton variant="standard" size="xsmall" icon={Ellipsis} aria-label={`Actions on ${name}`} data-row-menu={name} />
        }
        items={[{ id: 'remove', label: 'Remove', onAction: onRemove, isDisabled: pending }]}
      />
    </div>
  );
}

/**
 * A card of the tab: its glyph in a box, its title with a count, its line, its Add and its body. Its Add waits (`isDisabled`) until the
 * triggers are read: a form that does not know them would name a trigger already taken, or offer a workflow already scheduled.
 */
function Section({
  kind,
  glyph,
  title,
  count,
  line,
  add,
  onAdd,
  isDisabled,
  children,
}: {
  kind: 'triggers' | 'schedules';
  glyph: GlyphName;
  title: string;
  count: number | undefined;
  line: string;
  add: string;
  onAdd: () => void;
  isDisabled: boolean;
  children: ReactNode;
}) {
  return (
    <Card variant="outlined" data-automation={kind} classNames={{ content: 'gap-4' }}>
      <div className="flex min-w-0 flex-wrap items-start gap-x-4 gap-y-3">
        <span className="flex size-8 shrink-0 items-center justify-center border border-outline-variant">
          <Glyph name={glyph} size={18} />
        </span>
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <Title size="medium" component="h2">
            {title}{' '}
            <span data-automation-count className="text-on-surface-variant">
              {count === undefined ? '' : count === 0 ? 'None' : count}
            </span>
          </Title>
          <Body component="p" size="medium" className="text-on-surface-variant">
            {line}
          </Body>
        </div>
        <Button variant="outlined" data-automation-add={kind} isDisabled={isDisabled} onPress={onAdd}>
          {add}
        </Button>
      </div>
      {children}
    </Card>
  );
}

/** One card trigger: its labels as chips, the workflow it starts with its quota, who keeps it, what it does now, and its menu. */
function TriggerRow({
  trigger: t,
  factory,
  pending,
  onRemove,
}: {
  trigger: Trigger;
  factory: string;
  pending: boolean;
  onRemove: () => void;
}) {
  if (t.spec.when.kind !== 'cards') return null;
  const now = triggerNow(t.status);
  const mine = t.status.from === 'factory';
  const clashes = t.status.clashes ?? [];
  return (
    <li
      data-factory-trigger={t.metadata.name}
      title={t.metadata.name}
      className={`relative border border-outline-variant p-3 ${TRIGGER_ROW}`}
    >
      <Cell label="When a card is labelled">
        <div className="flex flex-wrap gap-1.5 pr-8 @3xl/page:pr-0">
          {selectorTerms(t.spec.when.labelSelector).map((term) => (
            <Tag key={term} variant="outlined" data-trigger-label>
              <span className="font-mono">{term}</span>
            </Tag>
          ))}
        </div>
      </Cell>
      <Cell label="Starts">
        <TextLink {...workflowLink({ factory }, 'repo', t.spec.target.name)}>{t.spec.target.name}</TextLink>
        <Body component="span" size="small" data-trigger-quota={t.status.quota} title={quotaWords(t)} className="text-on-surface-variant">
          {t.status.quota === 'spends' ? 'Spends quota' : t.status.quota === 'free' ? 'No quota' : 'Quota unknown'}
        </Body>
      </Cell>
      <Cell label="Kept by">
        <Body component="span" size="medium">
          {t.status.from === 'template' ? 'Template' : 'This factory'}
        </Body>
      </Cell>
      <Cell label="Now">
        <Body
          component="span"
          size="medium"
          data-trigger-now={now.state}
          title={
            clashes
              .map((c) => `${c.card} waits: triggers ${c.with.join(', ')} clash. Change a selector or the card's labels.`)
              .join('\n') || undefined
          }
          className={now.state === 'clashing' ? ink.yours : undefined}
        >
          {now.state === 'clashing'
            ? `${now.clashes} ${now.clashes === 1 ? 'clash' : 'clashes'}`
            : now.state === 'queuing'
              ? `${now.queued} queued`
              : 'Idle'}
        </Body>
      </Cell>
      {mine ? <RowMenu name={t.metadata.name} onRemove={onRemove} pending={pending} /> : <span />}
    </li>
  );
}

/** One schedule: when it starts, the workflow and its brief, who keeps it, its next fire and last run, its menu, and a refused fire. */
function ScheduleRow({
  trigger: t,
  factory,
  now,
  pending,
  onRemove,
}: {
  trigger: Trigger;
  factory: string;
  now: Date;
  pending: boolean;
  onRemove: () => void;
}) {
  const when = t.spec.when;
  if (when.kind !== 'time') return null;
  const workflow = t.spec.target.name;
  const last = t.status.last;
  return (
    <li data-factory-schedule={workflow} title={workflow} className="relative flex flex-col gap-2 border border-outline-variant p-3">
      <div className={TRIGGER_ROW}>
        <Cell label="At" className="pr-8 @3xl/page:pr-0">
          <Body component="span" size="medium" data-schedule-at>
            {cronWords(when.cron, when.tz)}
          </Body>
          <Body component="span" size="small" className="font-mono text-on-surface-variant">
            {when.cron}
          </Body>
        </Cell>
        <Cell label="Starts">
          <TextLink {...workflowLink({ factory }, 'repo', workflow)}>{workflow}</TextLink>
          <Body component="span" size="small" title={when.brief} className="truncate text-on-surface-variant">
            {when.brief}
          </Body>
        </Cell>
        <Cell label="Kept by">
          <Body component="span" size="medium">
            This factory
          </Body>
        </Cell>
        <Cell label="Next">
          <Body component="span" size="medium" data-schedule-next title={t.status.next ?? undefined}>
            {t.status.next ? fireWord(new Date(t.status.next), now) : 'Never'}
          </Body>
          {last && (
            <Body component="span" size="small" data-schedule-last className="text-on-surface-variant">
              Last run{' '}
              <TextLink to="/runs/$runId" params={{ runId: last.run }}>
                {last.run}
              </TextLink>
            </Body>
          )}
        </Cell>
        <RowMenu name={workflow} onRemove={onRemove} pending={pending} />
      </div>
      {t.status.refused && (
        <Body component="p" size="small" data-schedule-refused className={`[overflow-wrap:anywhere] ${ink.failure}`}>
          Its latest start was refused: {t.status.refused}
        </Body>
      )}
    </li>
  );
}

/** What a card holds under its head: the rows of `list` under their head row, or why there are none: still read, not read, or none set. */
function Listed({
  list,
  error,
  empty,
  columns,
  row,
}: {
  list: readonly Trigger[] | undefined;
  error: unknown;
  empty: ReactNode;
  columns: readonly string[];
  row: (t: Trigger) => ReactNode;
}) {
  if (list === undefined && error instanceof Error) return <ReadTrouble what="the triggers" error={error} />;
  if (list === undefined)
    return (
      <Reading label="Reading the triggers…" className="flex flex-col gap-2">
        <ReadingLines widths={['w-1/2', 'w-3/4']} />
      </Reading>
    );
  if (list.length === 0) return empty;
  return (
    <div className="flex flex-col gap-2">
      <Head columns={columns} />
      <ul className="flex flex-col gap-2">{list.map(row)}</ul>
    </div>
  );
}

/** The Remove of a trigger or a schedule of the factory `name`, which reads its triggers again once it is done. */
function useRemoval(name: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (one: { kind: 'trigger' | 'schedule'; name: string }) => {
      if (one.kind === 'trigger') await triggers.delete(name, one.name);
      else await schedules.delete(name, one.name);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: factoryTriggersQuery(name).queryKey, exact: true }),
  });
}

/** The two dialogs the Adds open, each shut but the one `adding` names. */
function Dialogs({
  factory,
  triggers: held,
  adding,
  onClose,
}: {
  factory: Pick<Factory, 'name' | 'workflows'>;
  triggers: readonly Trigger[];
  adding: 'trigger' | 'schedule' | null;
  onClose: () => void;
}) {
  const offered = factory.workflows ?? [];
  const scheduled = held.filter((t) => t.spec.when.kind === 'time').map((t) => t.spec.target.name);
  return (
    <>
      <AddTrigger factory={factory.name} workflows={offered} triggers={held} isOpen={adding === 'trigger'} onClose={onClose} />
      <AddSchedule factory={factory.name} workflows={offered} scheduled={scheduled} isOpen={adding === 'schedule'} onClose={onClose} />
    </>
  );
}

/**
 * The tab: reads the factory's triggers and draws its Triggers and Schedules cards, each with the dialog its Add opens.
 * @param props.factory The factory: its name, and the workflows it offers, which a new trigger or schedule may start.
 */
export function AutomationTab({ factory }: { factory: Pick<Factory, 'name' | 'workflows'> }) {
  const name = factory.name;
  const now = new Date(useNow(60_000));
  const { data, error } = useQuery(factoryTriggersQuery(name));
  const [adding, setAdding] = useState<'trigger' | 'schedule' | null>(null);
  const remove = useRemoval(name);
  const cards = data?.filter((t) => t.spec.when.kind === 'cards');
  const timed = data?.filter((t) => t.spec.when.kind === 'time');
  const asked = remove.isPending ? remove.variables : undefined;
  const refusal = (kind: 'trigger' | 'schedule') =>
    remove.isError && remove.variables.kind === kind && <Refusal error={remove.error} not="Not removed" />;
  return (
    <div data-automation-tab={name} className="flex flex-col gap-4">
      <Section
        kind="triggers"
        glyph="trigger"
        title="Triggers"
        count={cards?.length}
        line="Start a workflow when something happens: a card is given its labels."
        add="Add a trigger"
        onAdd={() => setAdding('trigger')}
        isDisabled={data === undefined}
      >
        <Listed
          list={cards}
          error={error}
          columns={['When a card is labelled', 'Starts', 'Kept by', 'Now']}
          empty={
            <Body component="p" size="medium" data-no-triggers className="text-on-surface-variant">
              No workflow starts on its own when a card is labelled.
            </Body>
          }
          row={(t) => (
            <TriggerRow
              key={t.metadata.name}
              trigger={t}
              factory={name}
              pending={asked?.kind === 'trigger' && asked.name === t.metadata.name}
              onRemove={() => remove.mutate({ kind: 'trigger', name: t.metadata.name })}
            />
          )}
        />
        {refusal('trigger')}
      </Section>
      <Section
        kind="schedules"
        glyph="schedule"
        title="Schedules"
        count={timed?.length}
        line="Start a workflow at set times, whatever happens: every weekday at 9 AM, every hour."
        add="Add a schedule"
        onAdd={() => setAdding('schedule')}
        isDisabled={data === undefined}
      >
        <Listed
          list={timed}
          error={error}
          columns={['At', 'Starts', 'Kept by', 'Next']}
          empty={
            <Body component="p" size="medium" data-no-schedules className="text-on-surface-variant">
              No workflow starts on its own at a time.
            </Body>
          }
          row={(t) => (
            <ScheduleRow
              key={t.metadata.name}
              trigger={t}
              factory={name}
              now={now}
              pending={asked?.kind === 'schedule' && asked.name === t.spec.target.name}
              onRemove={() => remove.mutate({ kind: 'schedule', name: t.spec.target.name })}
            />
          )}
        />
        {refusal('schedule')}
      </Section>
      <Dialogs factory={factory} triggers={data ?? []} adding={adding} onClose={() => setAdding(null)} />
    </div>
  );
}
