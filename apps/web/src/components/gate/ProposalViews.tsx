/**
 * The views a proposal changes, drawn before it applies: one part for its page and the chat, under the changes it draws.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PROPOSAL_NOT_YET_APPLIED, PROPOSAL_OFFERS, type Proposal, type ProposableKind } from 'objects';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label } from 'ui/ds';
import { definitionNowQuery } from '@/lib/api/proposals';
import { troubleLine } from '@/lib/api/read';
import { proposedSchemaOf, proposedViewsOf, schemaIsNow, type ProposedFiller, type ProposedView } from '@/lib/proposalViews';
import type { ProposalFields } from '@/lib/useProposalFields';
import { useViewPreview } from '@/lib/useViewPreview';
import { isObject, jsonRead } from '@/lib/api/viewJson';
import { ViewPreview } from '../closeout/ViewPreview';

/** What each view is called on its row. */
const CALLED = { view: 'View', gateView: 'Gate view' } as const;

/**
 * The spec of the definition `kind` `name` as the proposal leaves it: its own where it carries one, else as the factory holds it
 * now; null for none, undefined while it is read. `now` says whether what is read of it may be newer than the proposal.
 */
function useDefinition(factory: string, entries: readonly ProposalFields[], kind: ProposableKind, name: string | null) {
  const entry = entries.find(({ object }) => object?.kind === kind && object.metadata.name === name);
  const { data, error } = useQuery({ ...definitionNowQuery(factory, kind, name ?? ''), enabled: name !== null && entry === undefined });
  if (name === null) return { spec: null, now: false, error: null };
  if (entry === undefined) return { spec: data, now: true, error };
  if (entry.read === 'trouble') return { spec: undefined, now: true, error: entry.error };
  return { spec: entry.read === 'reading' ? undefined : (entry.after ?? null), now: schemaIsNow(entry, null), error: null };
}

/**
 * The text of the schema of the agent that fills a proposed step: null where nobody does or it declares none, undefined while it is read;
 * whether it is as the factory holds it now, rather than as proposed; and why it is not there.
 */
function useFillerSchema(factory: string, entries: readonly ProposalFields[], filler: ProposedFiller) {
  const hire = useDefinition(factory, entries, 'Hire', filler?.kind === 'hire' ? filler.name : null);
  const hired = isObject(hire.spec) && typeof hire.spec.agent === 'string' ? hire.spec.agent : null;
  const name = filler?.kind === 'agent' ? filler.name : hired;
  const agent = useDefinition(factory, entries, 'Agent', name);
  const error = hire.error ?? agent.error;
  const asItStands = hire.now || agent.now;
  if (error) return { schema: null, asItStands, trouble: troubleLine('its agent', error) };
  if (hire.spec === undefined || agent.spec === undefined) return { schema: undefined, asItStands, trouble: null };
  if (name !== null && agent.spec === null) return { schema: null, asItStands, trouble: `There is no agent ${name} here.` };
  const output = isObject(agent.spec) && isObject(agent.spec.output) ? agent.spec.output.text : null;
  return { schema: typeof output === 'string' ? output : null, asItStands, trouble: null };
}

/**
 * One view as proposed, drawn. Where the proposal is past and a schema of its fields, its own or its agent's, is read as it stands now,
 * they may be newer than the view, which it says.
 */
function ProposedDrawing({
  factory,
  entries,
  view,
  past,
}: {
  factory: string;
  entries: readonly ProposalFields[];
  view: ProposedView;
  past: boolean;
}) {
  const filler = useFillerSchema(factory, entries, view.filler);
  const merged = filler.schema === undefined ? null : proposedSchemaOf(filler.schema, view.schema);
  const read = jsonRead(view.text);
  const trouble = filler.trouble ?? merged?.trouble ?? ('trouble' in read ? read.trouble : null);
  const asked =
    trouble === null && merged?.schema !== undefined && 'value' in read
      ? { schema: merged.schema, view: read.value, use: view.view === 'view' ? ('closeout' as const) : ('gate' as const) }
      : null;
  const shown = useViewPreview({ written: true, check: trouble !== null ? 'stopped' : merged === null ? 'out' : 'clean', asked });
  if (trouble !== null)
    return (
      <Body component="p" size="small" data-view-undrawn className="m-0 wrap-anywhere text-on-surface-variant">
        Not drawn. {trouble}
      </Body>
    );
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {past && (filler.asItStands || view.schemaNow) && (
        <Body component="p" size="small" data-view-moved className="m-0 text-on-surface-variant">
          Its fields may have changed since.
        </Body>
      )}
      <ViewPreview use={view.view === 'view' ? 'closeout' : 'gate'} shown={shown} />
    </div>
  );
}

/** One view's row: its step or its agent and which view it is, and, while open, its drawing, asked for only then. */
function ProposedRow({ opens, ...drawn }: Parameters<typeof ProposedDrawing>[0] & { opens: boolean }) {
  const { object, step, view } = drawn.view;
  const [open, setOpen] = useState(opens);
  return (
    <Disclosure isExpanded={open} onExpandedChange={setOpen} data-proposed-view={`${step ?? object}/${view}`}>
      <DisclosureTrigger className="min-h-10 gap-2 px-1">
        <Body size="medium" component="span" className="min-w-0 wrap-anywhere">
          <span className="font-mono">{step ?? object}</span> · {CALLED[view]}
        </Body>
      </DisclosureTrigger>
      <DisclosurePanel isUnstyled>
        {open && (
          <div className="min-w-0 px-1 pt-2 pb-3">
            <ProposedDrawing {...drawn} />
          </div>
        )}
      </DisclosurePanel>
    </Disclosure>
  );
}

/**
 * The views `proposal` writes or changes, a fold each, the first open while the proposal waits. Nothing where it changes none.
 * @param props.factory The factory's name.
 * @param props.proposal The proposal.
 * @param props.entries Its changes, as `useProposalFields` read them.
 */
export function ProposalViews({ factory, proposal, entries }: { factory: string; proposal: Proposal; entries: readonly ProposalFields[] }) {
  const views = proposedViewsOf(entries);
  if (views.length === 0) return null;
  const { phase } = proposal.status;
  return (
    <section data-proposal-views className="flex min-w-0 flex-col gap-2">
      <Label size="medium" component="h2" className="text-on-surface-variant uppercase">
        Views
      </Label>
      <div className="flex min-w-0 flex-col divide-y divide-outline-variant border-y border-outline-variant">
        {views.map((view, at) => (
          <ProposedRow
            key={`${view.object}/${view.step}/${view.view}`}
            factory={factory}
            entries={entries}
            view={view}
            past={!PROPOSAL_NOT_YET_APPLIED.includes(phase)}
            opens={at === 0 && PROPOSAL_OFFERS[phase].approve}
          />
        ))}
      </div>
    </section>
  );
}
