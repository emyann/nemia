import { useState } from 'react';
import { useQuery, useQueryClient, useSuspenseQuery, type QueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { PageName, TextLink, CutPress } from '@/components/look';
import { RadioTile, RadioTileGroup } from 'ui/parts';
import { TextField } from 'ui/ds';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { factoryWorkflowsQuery } from '@/lib/api/workflows';
import { startRepo } from '@/lib/factories';
import { fileCard, startCard } from '@/lib/api/inbox';
import { quotaQuery } from '@/lib/api/quota';
import { workflowStatsQuery } from '@/lib/api/stats';
import { dollars } from 'ui/facts/money';
import { durationWords } from '@/lib/duration';
import { quotaShort } from '@/lib/footer';
import { useNow } from 'ui/parts';
import { type Picked, pickOf, type Refusal, refusalOf } from '@/lib/refusal';
import { RefusalBox } from '../remedy/RefusalBox';
import type { InboxEntry } from '@/lib/api/inbox';
import {
  costLineOf,
  ESTIMATE_WORDS,
  FIRST_CARD_LABEL,
  FIRST_RUN_ESTIMATE,
  firstGatesOf,
  firstWorkflowOf,
  SUGGESTIONS,
} from '@/lib/firstCard';

/** The factory a first card is filed in: the one chosen, else the first with a writable volume, else the first of the store's. */
const factoryFiledIn = (factories: readonly Factory[], chosen: string | undefined) => {
  const own = factories.filter((f) => !f.default);
  return own.find((f) => f.name === chosen) ?? own.find((f) => f.worksOn.length > 0) ?? own[0];
};

/**
 * The gates the first card's run is started with (`firstGatesOf`), read off the factory's listing of its workflow, which says its ending
 * step. A workflow the factory wires to no one repository, or a listing that does not answer, gives none known, and the start says the
 * api's refusal.
 */
const readFirstGates = async (queryClient: QueryClient, factory: Factory, workflow: string) => {
  const on = startRepo(factory, workflow);
  if (!('repo' in on)) return firstGatesOf(undefined);
  const listed = await queryClient.ensureQueryData(factoryWorkflowsQuery({ factory: factory.name, repo: on.repo })).catch(() => []);
  return firstGatesOf(listed.find((w) => w.name === workflow && w.error === null)?.steps);
};

/**
 * The start of a first card: read the gates of its workflow (`readFirstGates`), file it labelled as the first card, start it gated at its
 * ending, and open the run's page. It is `pending` from the press until the page opens or the api refuses.
 */
function useFirstStart() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [refused, setRefused] = useState<Refusal | null>(null);
  const failed = (refusal: Refusal) => {
    setPending(false);
    setRefused(refusal);
  };
  const begin = async (card: Pick<InboxEntry, 'name' | 'factory'>, asked: Parameters<typeof startCard>[1]) => {
    setPending(true);
    setRefused(null);
    try {
      const started = await startCard(card, asked);
      await navigate({ to: '/runs/$runId', params: { runId: started.id } });
    } catch (err) {
      const make = (picked: readonly Picked[]) => void begin(card, { ...asked, workflow: pickOf(picked, 'workflows') ?? asked.workflow });
      failed(refusalOf(err, { command: 'start', keys: ['workflows'], holds: ['brief'], make }));
    }
  };
  const start = async (factory: Factory, workflow: string, body: string) => {
    setPending(true);
    setRefused(null);
    const gates = await readFirstGates(queryClient, factory, workflow);
    try {
      const card = await fileCard({ factory: factory.name, body, workflow, label: [FIRST_CARD_LABEL] });
      await begin({ name: card.name, factory: factory.name }, { workflow, brief: body, ...(gates.length ? { gates } : {}) });
    } catch (err) {
      const make = (picked: readonly Picked[]) => void start(factory, pickOf(picked, 'workflow') ?? workflow, body);
      failed(refusalOf(err, { command: 'inbox add', keys: ['workflow'], make }));
    }
  };
  return { pending, refused, start, settled: () => setRefused(null) };
}

/**
 * The welcome's fourth milestone, "What first?", at `/welcome/card`: the factory it is filed in (a choice where the store holds several),
 * three suggested small changes that fill the card's words, which the person may replace with their own, the workflow it runs in
 * (`firstWorkflowOf`: the one the factory names where it offers it, else a choice of the factory's own), the cost line above Start, and
 * Start, which files the card labelled `FIRST_CARD_LABEL` and starts it, gated at its workflow's ending, then opens the run's page, where
 * the hints are. A refusal is said in the api's words; a skip leads to the board.
 */
export function FirstCard() {
  const { data: factories } = useSuspenseQuery(factoriesQuery);
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const factory = factoryFiledIn(factories, chosen);
  const offered = factory?.workflows ?? [];
  const first = firstWorkflowOf(offered, factory?.firstWorkflow ?? undefined);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const workflow = first ?? (picked !== undefined && offered.includes(picked) ? picked : undefined);
  const [body, setBody] = useState('');
  const { pending, refused, start, settled } = useFirstStart();
  const own = factories.filter((f) => !f.default);
  return (
    <article data-first-card={factory === undefined ? 'no-factory' : 'write'} className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <PageName>What first?</PageName>
        <p className="text-body-medium text-on-surface-variant">A card says what you want done.</p>
      </header>
      {factory === undefined ? (
        <p data-first-no-factory className="m-0 text-body-medium text-on-surface-variant">
          No factories. Make one first.
        </p>
      ) : (
        <>
          {own.length > 1 && (
            <RadioTileGroup label="Which factory?" layout="column" value={factory.name} onChange={(name) => setChosen(String(name))}>
              {own.map((f) => (
                <RadioTile key={f.name} value={f.name} data-first-factory={f.name} title={f.name} />
              ))}
            </RadioTileGroup>
          )}
          <CardWords body={body} onBody={setBody} pending={pending} />
          {first === undefined && <WorkflowChoice offered={offered} picked={picked} onPick={setPicked} />}
          {workflow !== undefined && <CostLine workflow={workflow} />}
          <RefusalBox refusal={refused} not="Not started" of="first" namespace={factory.name} onDone={settled} />
        </>
      )}
      <footer className="flex flex-wrap items-center justify-between gap-3">
        <TextLink to="/" data-welcome-skip>
          Skip
        </TextLink>
        {factory !== undefined && (
          <CutPress
            data-first-start
            pending={pending}
            isDisabled={workflow === undefined || body.trim() === ''}
            onPress={() => workflow !== undefined && start(factory, workflow, body.trim())}
          >
            Start
          </CutPress>
        )}
      </footer>
    </article>
  );
}

/** The card's words: the three suggestions, a press filling the field, and the field the person may write in. */
function CardWords({ body, onBody, pending }: { body: string; onBody: (body: string) => void; pending: boolean }) {
  return (
    <>
      <RadioTileGroup
        label="Suggestions"
        layout="column"
        value={SUGGESTIONS.find((s) => s.body === body)?.title ?? ''}
        onChange={(title) => onBody(SUGGESTIONS.find((s) => s.title === title)?.body ?? body)}
      >
        {SUGGESTIONS.map((s) => (
          <RadioTile key={s.title} value={s.title} data-first-suggestion={s.title} title={s.title} />
        ))}
      </RadioTileGroup>
      <div data-first-body>
        <TextField label="Your card" multiline value={body} onChange={onBody} isDisabled={pending} />
      </div>
    </>
  );
}

/** The factory's own workflows to run the card in, where it offers no quick. */
function WorkflowChoice({
  offered,
  picked,
  onPick,
}: {
  offered: readonly string[];
  picked: string | undefined;
  onPick: (name: string) => void;
}) {
  return (
    <RadioTileGroup label="Which workflow?" layout="column" value={picked ?? ''} onChange={(name) => onPick(String(name))}>
      {offered.map((name) => (
        <RadioTile key={name} value={name} data-first-workflow={name} title={name} />
      ))}
    </RadioTileGroup>
  );
}

/**
 * The cost line above Start: what one merged run of `workflow` cost and took on this store, where it measured any, else the stated
 * estimate (`costLineOf`), with the harness's current quota beside it where it was read.
 */
function CostLine({ workflow }: { workflow: string }) {
  const stats = useQuery(workflowStatsQuery(workflow));
  const quota = useQuery(quotaQuery);
  const line = costLineOf(stats.data, FIRST_RUN_ESTIMATE);
  const now = useNow(60_000);
  const short = quota.data?.state === 'fresh' ? quotaShort(quota.data, null, new Date(now)) : undefined;
  return (
    <p
      data-cost-line={line.kind}
      {...(line.kind === 'estimate' ? { title: "At the harness's API prices; nothing measured yet." } : {})}
      className="m-0 text-body-medium text-on-surface-variant"
    >
      {line.kind === 'measured'
        ? `About ${durationWords(line.ms, 'minute')} and ${dollars(line.dollars)} per run here.`
        : `Estimate: ${ESTIMATE_WORDS}.`}
      {short === undefined ? '' : ` Quota: ${short.text}${short.old ? `, ${short.old}` : ''}.`}
    </p>
  );
}
