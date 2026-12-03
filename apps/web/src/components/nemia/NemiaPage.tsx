import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Disclosure, DisclosurePanel, DisclosureTrigger, Skeleton, Title } from '@/components/ui/ds';
import { levelQuery, nemiaFactQuery, nemiaMemoryQuery, putLevel, type Level, type LevelAsk, type NemiaLevel } from '../../lib/api/nemia.ts';
import { type Bridge } from '../../lib/api/bridge.ts';
import { anyAbove, freshLevel, PRUNE_WORDS, sessionOf, spendWords } from '../../lib/nemia';
import { storeQuery } from '../../lib/api/store';
import { LevelSelect } from './LevelSelect';
import { clockWord } from '../../lib/quota';
import { useNow } from '../../lib/useNow';
import { PolicyRules } from './PolicyRules';
import { CopyButton } from '../command/CopyButton';
import { BridgeWords } from '../step/Facts';
import { TrustLine } from './NemiaTrust';
import { Pending, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * Nemia's own page, the store's own agent: while she and every factory are at Manual, Turn Nemia on; then her level and where it is
 * picked, her rules at Auto, her session's state, how to reach it, what her sessions cost and what a person allowed her, then her
 * memory, read-only. Each factory's level is in that factory's settings. A write sets what the page shows from the api's answer and
 * reads her level again; a refusal is shown in the api's words.
 */
export function NemiaPage() {
  const queryClient = useQueryClient();
  const { data, error } = useQuery(levelQuery);
  const write = useMutation({
    mutationFn: (ask: LevelAsk) => putLevel(ask),
    onSuccess: (now) => {
      queryClient.setQueryData(levelQuery.queryKey, now);
      void queryClient.invalidateQueries({ queryKey: levelQuery.queryKey, exact: true });
    },
  });
  const ask = (level: LevelAsk) => {
    write.reset();
    write.mutate(level);
  };
  const askLevel = (level: Level) => ask({ level });
  const out = write.isPending ? write.variables : undefined;
  return (
    <section aria-label="Nemia" data-nemia-page className="flex flex-col gap-6">
      {data ? (
        <>
          {!anyAbove(data) && <TurnOn />}
          <LevelPart nemia={data} pending={write.isPending} onAsk={askLevel} />
          {write.error && (
            <div data-nemia-refused className="flex flex-col gap-1 rounded-lg border border-failure/40 bg-failure/5 px-3 py-2">
              <Body size="medium" className="font-medium text-failure">
                Not set:
              </Body>
              <Body size="small" className="font-mono break-words whitespace-pre-wrap text-failure">
                {write.error.message}
              </Body>
            </div>
          )}
          <PolicyRules agent="nemia" />
          <SessionPart nemia={data} pending={write.isPending} out={out} onAsk={ask} />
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

/**
 * Nemia off, the store's own agent: a button that sets her level to Semi-auto, one approval, beside the line that does the same from the
 * command line, as the api answers it. A refusal is shown in the api's words.
 */
function TurnOn() {
  const queryClient = useQueryClient();
  const { data: store } = useQuery(storeQuery);
  const turnOn = useMutation({
    mutationFn: () => putLevel({ level: 'semi-auto' }),
    onSuccess: (now) => {
      queryClient.setQueryData(levelQuery.queryKey, now);
      void queryClient.invalidateQueries({ queryKey: levelQuery.queryKey, exact: true });
    },
  });
  return (
    <div data-nemia-off className="flex flex-col gap-2 rounded-lg border px-3 py-3">
      <Title size="small" component="h2">
        Nemia is off
      </Title>
      <Body size="medium">Let her keep a session of her own that asks you what waits on you.</Body>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outlined" size="xsmall" data-nemia-turn-on isDisabled={turnOn.isPending} onPress={() => turnOn.mutate()}>
          Turn Nemia on
        </Button>
        {store?.turnOnNemia != null && (
          <Body size="small" component="span" colorRole="on-surface-variant">
            or <code className="font-mono">{store.turnOnNemia}</code>
          </Body>
        )}
      </div>
      {turnOn.error && (
        <Body size="small" data-nemia-refused className="font-mono break-words whitespace-pre-wrap text-failure">
          {turnOn.error.message}
        </Body>
      )}
    </div>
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
 * Her level, picked among the three, what it means, and since when she is there; where the keeper could not trust her folder, beside the
 * switch, that no session of hers is filed, and why, in the api's words, which name the fix.
 */
function LevelPart({ nemia, pending, onAsk }: { nemia: NemiaLevel; pending: boolean; onAsk: (level: Level) => void }) {
  const now = useNow(60_000);
  return (
    <Part heading="Level" data-nemia-level={nemia.level}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <LevelSelect label="Her level" level={nemia.level} pending={pending} onPick={onAsk} marks={{ 'data-nemia-pick': true }} />
        {pending && (
          <Body size="small" component="span" colorRole="on-surface-variant">
            Writing…
          </Body>
        )}
      </div>
      <Body size="small" colorRole="on-surface-variant">
        {LEVEL_LINES[nemia.level]}
        {nemia.since !== null && <span data-nemia-since> Set at {clockWord(new Date(nemia.since), new Date(now))}.</span>}
      </Body>
      <TrustLine untrusted={nemia.untrusted} />
    </Part>
  );
}

/** What each level of hers means. */
const LEVEL_LINES: Record<Level, string> = {
  manual:
    'Manual: she operates no factory unless one is above Manual. A message in her chat still starts her, and she rests after 15 quiet minutes.',
  'semi-auto':
    'Semi-auto: the keeper keeps her session, and what waits on you waits for your answer. Back at Manual, she stays for the conversation and rests once it is quiet, unless a factory is still above Manual.',
  auto: 'Auto: as Semi-auto, but an answer the rules you confirmed allow in the run’s state is given without asking you. It holds in a session of hers filed since the board offered Auto: one kept from before asks you every answer until it is filed again — set her level and every factory above Manual to Manual, ending any raise, and once her session reads Resting, set them back.',
};

/**
 * Her session's state in the board's words; once her task is filed, its name and its phase as the runtime says it; stopped from outside, a
 * way to a fresh one, which draws the kit's small ProgressIndicator while the ask it sent is the one still out (`out`).
 */
function SessionPart({
  nemia,
  pending,
  out,
  onAsk,
}: {
  nemia: NemiaLevel;
  pending: boolean;
  out: LevelAsk | undefined;
  onAsk: (ask: LevelAsk) => void;
}) {
  const { kind, words } = sessionOf(nemia);
  const [sent, setSent] = useState<LevelAsk | null>(null);
  const fresh = () => {
    const ask = { level: freshLevel(nemia.level) };
    setSent(ask);
    onAsk(ask);
  };
  return (
    <Part heading="Her session" data-nemia-session data-state={kind}>
      <Body size="medium">{words}</Body>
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
      {kind === 'stopped' && (
        <div>
          <Button
            variant="outlined"
            size="xsmall"
            icon={out !== undefined && out === sent ? Pending : undefined}
            data-nemia-restart
            isDisabled={pending}
            onPress={fresh}
          >
            Start a fresh session
          </Button>
        </div>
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
      <div className="flex max-w-full items-center gap-1 self-start rounded-md border bg-surface-container-highest/40 px-2 py-1">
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
function SpendPart({ nemia }: { nemia: NemiaLevel }) {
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
                <code className="rounded bg-surface-container-highest px-1.5 py-0.5 font-mono">{rule}</code>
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
        <pre
          data-nemia-fact-text
          className="rounded-md border bg-surface-container-highest/40 px-3 py-2 font-mono break-words whitespace-pre-wrap"
        >
          {data.fact.text}
        </pre>
      </Body>
    );
  if (error instanceof Error) return <ReadTrouble what="this fact" error={error} className="mt-1 text-on-surface-variant" />;
  return (
    <Reading label="Reading the fact…" className="mt-1 rounded-md border px-3 py-2">
      <ReadingLines widths={['w-full', 'w-3/4']} className="font-mono" />
    </Reading>
  );
}
