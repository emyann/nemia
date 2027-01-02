import { Body, Card, Tag, Title } from 'ui/ds';
import type { ListedRun, WaitingRun } from '@/lib/api/runs';
import { judged, type UnjudgedRun } from '@/lib/api/judged';
import { namespaceOf } from '@/lib/factories';
import { waitActionOf } from '@/lib/waitAction';
import { waitOf } from '@/lib/runWords';
import { sentOf } from '@/lib/sent';
import { ANY_WAIT, OPENS } from '@/lib/words';
import { WaitAction } from './ApproveModal';
import { previewBar } from '../step/StepPreview';
import { CopyText, CutTag } from 'ui/parts';
import { CutButton, CutFrame, Run, TextLink, SentWord } from '../look';

/**
 * A run that waits on a person, as a card: the run part at lg (`Run`) — its meta line, its title, its step now and how long it has waited
 * on a person this time, its steps as its workflow's graph, each node a button that opens its step's sheet, and its cost; under them, on a
 * row of their own at the card's right, Approve or Answer at an approval's gate or a step that waits on an answer, or Fix it at a step
 * stopped by a check the api offers a fix of, which opens the step's part in a modal, then Open run; the card glowing yellow; how many of
 * `among`, the page's runs, wait on it, and each run its words name by its mark. It decides nothing and shows no command: the run's page
 * does. A run the list could not judge is a card of its own (`UnjudgedCard`).
 */
export function WaitingCard({ run, among = [], asOf }: { run: WaitingRun | UnjudgedRun; among?: readonly ListedRun[]; asOf: Date }) {
  return judged(run) ? <JudgedCard run={run} among={among} asOf={asOf} /> : <UnjudgedCard run={run} />;
}

/**
 * What a waiting run's card and its folded row hold to press: the button its wait asks for, that an answer is sent, or nothing.
 * @param run The run.
 * @param quiet Whether the button is the small one of a folded row.
 */
const actionFor = (run: WaitingRun, quiet = false) => {
  const wait = waitActionOf(waitOf(run));
  if (wait) return <WaitAction run={run} action={wait} quiet={quiet} />;
  return sentOf(run).length > 0 ? <SentWord /> : undefined;
};

/**
 * A waiting run the list could not judge, a task it reads having a journal that does not read: a wait on a person in no particular
 * words, its factory, its id for its title, a link, with a copy control, the list's sentence of why, and the button that opens its page;
 * no steps and no tiles, since nothing of it is judged.
 */
function UnjudgedCard({ run }: { run: UnjudgedRun }) {
  return (
    <CutFrame hue="yours" className="h-full">
      <Card
        component="article"
        variant="elevated"
        aria-label={run.id}
        data-run={run.id}
        data-unreadable=""
        className="overflow-visible bg-transparent shadow-none"
        classNames={{ content: 'gap-3 p-6' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span data-wait-ring className="inline-flex">
            <CutTag>
              <Tag data-wait-tag variant="filled" color="primary" className="uppercase">
                {ANY_WAIT.tag({ step: null, done: 0 })}
              </Tag>
            </CutTag>
          </span>
          <Tag data-factory={namespaceOf(run.factory)} variant="outlined" className="uppercase">
            {namespaceOf(run.factory)}
          </Tag>
        </div>
        <div className="flex flex-col items-start gap-1">
          <Title size="medium" className="relative z-10 m-0">
            <TextLink to="/runs/$runId" params={{ runId: run.id }}>
              {run.id}
            </TextLink>
          </Title>
          <CopyText text={run.id} />
        </div>
        <Body size="medium" data-sentence className="m-0">
          {run.unjudged}
        </Body>
        <div data-foot className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <CutButton to="/runs/$runId" params={{ runId: run.id }} quiet className="ml-auto">
            {OPENS}
          </CutButton>
        </div>
      </Card>
    </CutFrame>
  );
}

/**
 * A waiting run judged: the run part at lg (`Run`), each node of its graph a button that opens its step's sheet. Where nothing of it waits
 * any more but an ask that is sent, that it is sent stands where its action was.
 */
function JudgedCard({ run, among, asOf }: { run: WaitingRun; among: readonly ListedRun[]; asOf: Date }) {
  return <Run run={run} size="lg" asOf={asOf} among={among} wrap={previewBar(run, asOf)} action={actionFor(run)} className="h-full" />;
}

/**
 * A run that waits on a person, folded to two short lines (`Run` at sm, stacked): its title and how long it has waited, then its id's end,
 * its step now and the button its card holds, small, which opens the same modal. One the list could not judge says its id, a link, and
 * that it waits.
 * @param props.run The run.
 * @param props.asOf The instant its clock is said at.
 */
export function WaitingLine({ run, asOf }: { run: WaitingRun | UnjudgedRun; asOf: Date }) {
  if (judged(run)) return <Run run={run} size="sm" stacked asOf={asOf} action={actionFor(run, true)} className="h-full" />;
  return (
    <CutFrame hue="none" size={9} className="h-full">
      <div data-run={run.id} data-unreadable="" className="flex flex-col gap-1 px-3 py-2">
        <Body size="medium" component="span" className="flex min-w-0">
          <TextLink to="/runs/$runId" params={{ runId: run.id }} title={run.id} className="truncate">
            {run.id}
          </TextLink>
        </Body>
        <span className="flex min-h-8 items-center">
          <span data-wait-ring className="inline-flex">
            <CutTag>
              <Tag data-wait-tag variant="filled" color="primary" className="h-5 px-1.5 uppercase">
                {ANY_WAIT.tag({ step: null, done: 0 })}
              </Tag>
            </CutTag>
          </span>
        </span>
      </div>
    </CutFrame>
  );
}
