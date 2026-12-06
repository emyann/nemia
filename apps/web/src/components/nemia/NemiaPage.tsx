import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Skeleton, Tag, Title } from '@/components/ui/ds';
import { nemiaFactQuery, nemiaMemoryQuery, nemiaQuery, type NemiaStatus } from '../../lib/api/nemia.ts';
import { type Bridge } from '../../lib/api/bridge.ts';
import { isTurnOnRole, NEMIA_STATE_WORDS, OUTDATED_WORDS, PRUNE_WORDS, roleLine, roleWord, spendWords } from '../../lib/nemia';
import { PolicyRules } from './PolicyRules';
import { CopyButton } from '../command/CopyButton';
import { BridgeWords } from '../step/Facts';
import { TrustLine } from './NemiaTrust';
import { NemiaTurnOn } from './NemiaTurnOn';
import { CutTag, MeaningTag, Reading, ReadingLines, TextLink } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * Nemia's own page, the store's own agent: while no binding names her, Turn Nemia on (the factories she works in and her role there); then
 * the bindings that name her, her rules for Admin, her session's state, how to reach it, what her sessions cost and what a person allowed
 * her, then her memory, read-only. Each factory's bindings are in that factory's settings. A refusal is shown in the api's words.
 */
export function NemiaPage() {
  const { data, error } = useQuery(nemiaQuery);
  return (
    <section aria-label="Nemia" data-nemia-page className="flex flex-col gap-6">
      {data ? (
        <>
          {!data.bindings.length && <NemiaTurnOn />}
          <BindingsPart nemia={data} />
          <PolicyRules agent="nemia" />
          <SessionPart nemia={data} />
          <ReachPart reach={data.reach} bridge={data.bridge} />
          <SpendPart nemia={data} />
        </>
      ) : error instanceof Error ? (
        <ReadTrouble what="where she is" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading where she is…" className="flex flex-col gap-4">
          {[0, 1, 2].map((at) => (
            <div key={at} className="flex flex-col gap-2 border-t pt-4">
              <Skeleton className="h-5 w-36" />
              <ReadingLines widths={['w-full', 'w-2/3']} />
            </div>
          ))}
        </Reading>
      )}
      <MemoryPart />
    </section>
  );
}

/** One part of the page, under its heading. */
function Part({ heading, children, ...data }: { heading: string; children: ReactNode } & Record<`data-${string}`, string | boolean>) {
  return (
    <div {...data} className="flex flex-col gap-2 border-t pt-4">
      <Title size="small" component="h2">
        {heading}
      </Title>
      {children}
    </div>
  );
}

/**
 * The bindings that name her, each with its factory, its name and the role it gives her and what that role means; where the keeper could
 * not trust her folder, beside them, that no session of hers is filed, and why, in the api's words, which name the fix. A factory is bound
 * or not in its own settings; here they are all.
 */
function BindingsPart({ nemia }: { nemia: NemiaStatus }) {
  return (
    <Part heading="Her bindings" data-nemia-bindings={nemia.bindings.length}>
      {nemia.bindings.length ? (
        <ul className="flex flex-col gap-2">
          {nemia.bindings.map((b) => (
            <li
              key={`${b.factory ?? 'every'}/${b.binding}`}
              data-nemia-binding={b.binding}
              data-role={b.role}
              className="flex flex-col gap-1"
            >
              <span className="flex flex-wrap items-center gap-2">
                <Body size="medium" component="span" className="font-mono">
                  {b.factory === null ? (
                    'every factory'
                  ) : (
                    <TextLink to="/factories/$factory/settings" params={{ factory: b.factory }} className="font-mono">
                      {b.factory}
                    </TextLink>
                  )}
                </Body>
                <Tag color="neutral">{isTurnOnRole(b.role) ? roleWord(b.role) : b.role}</Tag>
              </span>
              {isTurnOnRole(b.role) && (
                <Body size="small" colorRole="on-surface-variant">
                  {roleLine(b.role)}
                </Body>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Body size="small" colorRole="on-surface-variant">
          No binding names her: she operates no factory. A message in her chat still starts her, and she rests after 15 quiet minutes.
        </Body>
      )}
      <TrustLine untrusted={nemia.untrusted} />
    </Part>
  );
}

/**
 * Her session's state as a tag, its sentence on hover; once her task is filed, its name and its phase as the runtime says it; stopped
 * from outside, a way to a fresh one, which draws the kit's small ProgressIndicator while the ask it sent is the one still out (`out`).
 */
function SessionPart({ nemia }: { nemia: NemiaStatus }) {
  const row = NEMIA_STATE_WORDS[nemia.state];
  return (
    <Part heading="Her session" data-nemia-session data-state={nemia.state}>
      <span title={nemia.unkept?.message ?? row.title} data-nemia-state-word={row.word} className="inline-flex flex-none self-start">
        <CutTag>
          <MeaningTag hue={row.hue} form="container" className="uppercase">
            {row.word}
          </MeaningTag>
        </CutTag>
      </span>
      {nemia.outdated && (
        <Body size="small" colorRole="on-surface-variant" data-nemia-outdated>
          {OUTDATED_WORDS}
        </Body>
      )}
      {nemia.phase !== null && (
        <Body size="small" colorRole="on-surface-variant" className="flex flex-wrap gap-x-4 gap-y-1">
          <span>
            Task{' '}
            <code data-nemia-task className="font-mono">
              {nemia.task}
            </code>
          </span>
          <span>
            Phase{' '}
            <code data-nemia-phase className="font-mono">
              {nemia.phase}
            </code>
          </span>
        </Body>
      )}
      {row.restart && (
        <Body size="small" colorRole="on-surface-variant" data-nemia-restart>
          Her next message in her chat starts a fresh session.
        </Body>
      )}
    </Part>
  );
}

/**
 * How a person reaches her session, as the api says it: its first line a command to copy, the rest sentences, but for the line her bridge
 * says, drawn from `bridge` itself: her web link to open, or why it is not up. None while none runs.
 */
function ReachPart({ reach, bridge }: { reach: readonly string[]; bridge: Bridge | null }) {
  if (!reach.length) return null;
  const [command, ...lines] = reach;
  const rest = bridge === null ? lines : lines.slice(0, -1);
  return (
    <Part heading="Reach her" data-nemia-reach>
      <div className="flex max-w-full items-center gap-1 self-start border bg-surface-container-highest/40 px-2 py-1">
        <Body size="small" component="span" className="min-w-0">
          <code data-nemia-attach className="font-mono break-all">
            {command}
          </code>
        </Body>
        <CopyButton text={command} />
      </div>
      {rest.map((line) => (
        <Body size="small" colorRole="on-surface-variant" key={line}>
          {line}
        </Body>
      ))}
      {bridge && (
        <Body size="small" colorRole="on-surface-variant">
          <BridgeWords bridge={bridge} data-nemia-bridge />
        </Body>
      )}
    </Part>
  );
}

/** What her ended sessions cost, once one is filed, and the allow rules a person gave her at a prompt, beyond what is built in. */
function SpendPart({ nemia }: { nemia: NemiaStatus }) {
  if (nemia.spend === null && !nemia.allows.length) return null;
  return (
    <Part heading="What she spent and was allowed">
      {nemia.spend !== null && (
        <Body size="medium" data-nemia-spend>
          {spendWords(nemia.spend)}
        </Body>
      )}
      {nemia.allows.length > 0 && (
        <div data-nemia-allows className="flex flex-col gap-1">
          <Body size="small" colorRole="on-surface-variant">
            Allowed at a prompt, beyond what is built in (her folder's local settings):
          </Body>
          <span className="flex flex-wrap gap-1">
            {nemia.allows.map((rule) => (
              <Body size="small" component="span" key={rule}>
                <code className="bg-surface-container-highest px-1.5 py-0.5 font-mono">{rule}</code>
              </Body>
            ))}
          </span>
        </div>
      )}
    </Part>
  );
}

/** The facts she keeps, each by name and opened to read its words, then how a person has one pruned: by asking her. */
function MemoryPart() {
  const { data, error } = useQuery(nemiaMemoryQuery);
  return (
    <Part heading="Her memory" data-nemia-memory>
      {data ? (
        data.facts.length ? (
          <ul className="flex flex-col gap-1">
            {data.facts.map((name) => (
              <li key={name}>
                <Fact name={name} />
              </li>
            ))}
          </ul>
        ) : (
          <Body size="medium" colorRole="on-surface-variant" data-nemia-no-facts>
            She keeps no facts yet.
          </Body>
        )
      ) : error instanceof Error ? (
        <ReadTrouble what="her memory" error={error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading her memory…">
          <ReadingLines widths={['w-40', 'w-32', 'w-48']} className="font-mono" />
        </Reading>
      )}
      <Body size="small" colorRole="on-surface-variant" data-nemia-prune>
        {PRUNE_WORDS}
      </Body>
    </Part>
  );
}

/** One fact by name, folded; its words read and drawn only while it is open. */
function Fact({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Disclosure data-nemia-fact={name} isExpanded={open} onExpandedChange={setOpen}>
      <DisclosureTrigger className="font-mono">{name}</DisclosureTrigger>
      <DisclosurePanel>{open && <FactText name={name} />}</DisclosurePanel>
    </Disclosure>
  );
}

/** A fact's words, as she wrote them. */
function FactText({ name }: { name: string }) {
  const { data, error } = useQuery(nemiaFactQuery(name));
  if (data?.fact)
    return (
      <Body size="small" component="div" className="mt-1">
        <pre data-nemia-fact-text className="border bg-surface-container-highest/40 px-3 py-2 font-mono break-words whitespace-pre-wrap">
          {data.fact.text}
        </pre>
      </Body>
    );
  if (error instanceof Error) return <ReadTrouble what="this fact" error={error} className="mt-1 text-on-surface-variant" />;
  return (
    <Reading label="Reading the fact…" className="mt-1 border px-3 py-2">
      <ReadingLines widths={['w-full', 'w-3/4']} className="font-mono" />
    </Reading>
  );
}
