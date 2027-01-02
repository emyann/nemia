/**
 * A proposal's changes in short, drawn without their diffs (`ProposalCard`, and her chat through it): the contents list of the page's
 * aside, each object and each of its fields with its counts, a press away from its diff (`ChangesContents`); and the folds the narrow
 * page and the chat draw, one an object, opened where it widens access while the proposal waits on the person, in the chat only, where
 * no whole diff stands beside it (`foldedOpen`); on the page each fold links to its diff, its fields under it (`ChangesFolded`).
 * Both read what `useProposalFields` read.
 */
import { widensHue } from '@/lib/proposals';
import type { MouseEvent } from 'react';
import { fieldLines, type Proposal, type ProposalChange } from 'objects';
import { DiffCount, DiffLines, Glyph, HiddenText, KIND_GLYPH, WidensMark } from 'ui/parts';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger } from 'ui/ds';
import { foldedOpen } from '@/lib/proposalStatus';
import type { ProposalFields } from '@/lib/useProposalFields';
import { diffId } from './ProposalDiff';

/**
 * Jump to the diff `id` names, inside the page's own column: the router's scroll restoration never fights a link that moves nothing else.
 * @param id The element's id.
 */
const jumpTo = (id: string) => (event: MouseEvent) => {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  target.scrollIntoView({ block: 'start' });
};

/** Lines of a change, one each, wrapping, the whole text kept. */
function Lines({ lines }: { lines: readonly string[] }) {
  return lines.map((line) => (
    <li key={line}>
      <Body size="small" component="span" className="min-w-0 wrap-anywhere text-on-surface-variant">
        <HiddenText text={line} />
      </Body>
    </li>
  ));
}

/**
 * What a change widens by, one line each; nothing where it does not.
 * @param props.change The change.
 * @param props.className Where the list stands, beside its siblings.
 */
function ChangeWidens({ change, className }: { change: ProposalChange; className: string }) {
  const { widenedBy = [] } = change;
  if (widenedBy.length === 0) return null;
  return (
    <ul data-proposal-widened-by className={`flex flex-col gap-0.5 ${className}`}>
      <Lines lines={widenedBy} />
    </ul>
  );
}

/**
 * What a change's approver should know of it, one line each; nothing where nothing is said. Never under a closed fold.
 * @param props.change The change.
 * @param props.className Where the list stands, beside its siblings.
 */
function ChangeWarnings({ change, className }: { change: ProposalChange; className: string }) {
  const { warnings = [] } = change;
  if (warnings.length === 0) return null;
  return (
    <ul data-proposal-warnings className={`flex flex-col gap-0.5 ${className}`}>
      <Lines lines={warnings} />
    </ul>
  );
}

/**
 * The aside's contents: each object of `entries` with its kind, name, WIDENS where it widens and counts, and each field under it with its
 * counts, every row a link to its diff.
 * @param props.proposal The proposal, whose phase colours WIDENS.
 * @param props.entries Its changes, as `useProposalFields` read them.
 */
export function ChangesContents({ proposal, entries }: { proposal: Proposal; entries: readonly ProposalFields[] }) {
  return (
    <ul data-proposal-contents className="flex flex-col gap-2">
      {entries.map((entry) => (
        <li key={diffId(entry.change)} className="flex flex-col gap-1">
          <a
            href={`#${diffId(entry.change)}`}
            onClick={jumpTo(diffId(entry.change))}
            className="flex min-w-0 items-center gap-2 text-on-surface hover:underline"
          >
            <span className="inline-flex shrink-0 text-on-surface-variant">
              {entry.object && <Glyph name={KIND_GLYPH[entry.object.kind]} size={14} />}
            </span>
            <Body size="small" component="span" className="min-w-0 flex-1 font-mono break-all">
              {entry.change.name}
            </Body>
            {entry.change.access === 'widens' && <WidensMark hue={widensHue(proposal.status.phase)} />}
            <DiffCount added={entry.lines.added} removed={entry.lines.removed} />
          </a>
          <ChangeWidens change={entry.change} className="pl-6" />
          <ChangeWarnings change={entry.change} className="pl-6" />
          {entry.fields.length > 0 && (
            <ul className="flex flex-col gap-0.5 pl-6">
              {entry.fields.map((field, at) => {
                const counts = fieldLines(field);
                return (
                  <li key={field.path}>
                    <a
                      href={`#${diffId(entry.change, at)}`}
                      onClick={jumpTo(diffId(entry.change, at))}
                      className="flex min-w-0 items-baseline justify-between gap-2 text-on-surface-variant hover:underline"
                    >
                      <Body size="small" component="span" className="min-w-0 break-all">
                        <HiddenText text={field.path} />
                      </Body>
                      <DiffCount added={counts.added} removed={counts.removed} />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * The folds of the narrow page and the chat: one a object of `entries`, its kind's glyph, name, WIDENS and counts on its row, and under
 * it each field with its counts, a list of tools as the set rows it changes; what to know of it stands outside its fold,
 * always seen. One that widens access stands open while the proposal waits.
 * @param props.proposal The proposal, whose phase colours WIDENS and opens a widening fold.
 * @param props.entries Its changes, as `useProposalFields` read them.
 */
export function ChangesFolded({
  proposal,
  entries,
  form,
}: {
  proposal: Proposal;
  entries: readonly ProposalFields[];
  form: 'page' | 'chat';
}) {
  const phase = proposal.status.phase;
  return (
    <div data-proposal-folds className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
      {entries.map((entry) => (
        <div key={diffId(entry.change)} className="min-w-0">
          <Disclosure defaultExpanded={foldedOpen({ form, phase, access: entry.change.access })}>
            <DisclosureTrigger
              className="min-h-10 gap-2 px-1"
              trailing={
                <span className="flex items-center gap-2">
                  {entry.change.access === 'widens' && <WidensMark hue={widensHue(phase)} />}
                  <DiffCount added={entry.lines.added} removed={entry.lines.removed} />
                </span>
              }
            >
              <span className="flex min-w-0 items-center gap-2">
                {entry.object && (
                  <span className="inline-flex shrink-0 text-on-surface-variant">
                    <Glyph name={KIND_GLYPH[entry.object.kind]} size={15} />
                  </span>
                )}
                <Body size="medium" component="span" className="min-w-0 font-mono break-all">
                  {entry.change.name}
                </Body>
              </span>
            </DisclosureTrigger>
            <DisclosurePanel isUnstyled>
              {form === 'page' && (
                <a
                  href={`#${diffId(entry.change)}`}
                  onClick={jumpTo(diffId(entry.change))}
                  data-proposal-to-diff
                  className="mb-1 ml-7 inline-block underline underline-offset-2"
                >
                  <Body size="small" component="span">
                    Go to its diff
                  </Body>
                </a>
              )}
              <ChangeWidens change={entry.change} className="mb-1 pl-7" />
              <ul className="flex flex-col gap-1 pb-2 pl-7">
                {entry.fields.map((field) => {
                  const counts = fieldLines(field);
                  return (
                    <li key={field.path} className="flex flex-col gap-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <Body size="small" component="span" className="min-w-0 break-all">
                          <HiddenText text={field.path} />
                        </Body>
                        <DiffCount added={counts.added} removed={counts.removed} />
                      </span>
                      {field.set && <DiffLines rows={field.set.rows} numbered={false} />}
                    </li>
                  );
                })}
              </ul>
            </DisclosurePanel>
          </Disclosure>
          <ChangeWarnings change={entry.change} className="pb-2 pl-7" />
        </div>
      ))}
    </div>
  );
}
