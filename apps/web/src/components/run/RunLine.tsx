/**
 * The result of a run, said once under its title: for a run that succeeded, where its words come from (`resultSourceOf`) — the
 * conditions its last wait met, as their writers wrote them, an address in a sentence pressable; else the latest of what its nodes sent
 * and made; else that it handed nothing on. For a run that has not succeeded, where it stands
 * (`resultOf`, `runEndOf`), linked to the step that says it.
 */
import { Fragment } from 'react';
import { stepAnchor } from '@/lib/asks';
import { ink, type Hue } from 'ui/facts/meaning';
import { routeGiven } from '@/lib/routing';
import { linkedWords, metConditions, resultNodesOf, resultSourceOf } from '@/lib/runOverview';
import { resultOf, resultStepsOf, runEndOf, runSucceeded } from '@/lib/runResult';
import type { RunDetail, StepView } from '@/lib/runView';
import { ENDED, JOINING, PERSON } from '@/lib/words';
import { cn } from '@/lib/utils';
import { sentPieces } from '@/lib/sentWords';
import { TextLink } from '../look';
import { Body } from 'ui/ds';

/** Where the run stands, until it has succeeded. */
type Why = Extract<ReturnType<typeof resultOf>, { kind: 'stands' }>['why'];

/** How the line says where the run stands, in the rail's words (`PERSON`), and its hue. */
const STANDS: Record<Why, { words: string; hue: Hue }> = {
  yours: { words: PERSON['awaiting-approval'].rail, hue: 'yours' },
  failed: { words: PERSON.failed.rail, hue: 'failure' },
  working: { words: PERSON.working.rail, hue: 'alive' },
  awaiting: { words: PERSON['waiting-on-condition'].rail, hue: 'sage' },
  queued: { words: PERSON.queued.rail, hue: 'grey' },
  paused: { words: PERSON.paused.rail, hue: 'grey' },
  toCome: { words: PERSON.waiting.rail, hue: 'grey' },
};

/** A sentence, each address in it a link. */
function Sentence({ text }: { text: string }) {
  return linkedWords(text).map((piece, i) =>
    piece.kind === 'link' ? (
      <a key={i} href={piece.text} target="_blank" rel="noreferrer" className="underline underline-offset-2 break-all">
        {piece.text}
      </a>
    ) : (
      <span key={i}>{piece.text}</span>
    ),
  );
}

/** A step's name, linked to its row on the page. */
function ToStep({ run, step }: { run: string; step: string }) {
  return (
    <TextLink to="/runs/$runId" params={{ runId: run }} hash={stepAnchor(step)} data-result-step={step} className="font-mono">
      {step}
    </TextLink>
  );
}

/** A piece of what a node sent: its words, or the run or card it names, a link. */
function SentPiece({ piece }: { piece: ReturnType<typeof sentPieces>[number] }) {
  if (typeof piece === 'string') return piece;
  if ('run' in piece)
    return (
      <TextLink to="/runs/$runId" params={{ runId: piece.run }}>
        {piece.run}
      </TextLink>
    );
  return (
    <TextLink to="/inbox/$name" params={{ name: piece.card }}>
      {piece.card}
    </TextLink>
  );
}

/** What a node sent, in the words the runs list says too (`sentPieces`), each run or card a link. */
function SentWords({ step }: { step: StepView }) {
  if (!step.sent) return null;
  return sentPieces(step.sent).map((piece, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <SentPiece piece={piece} />
    </Fragment>
  ));
}

/** The line of a run that succeeded. */
function Settled({ run }: { run: RunDetail }) {
  const source = resultSourceOf(resultNodesOf(run));
  const step = (name: string) => run.steps.find((s) => s.name === name);
  const thing = (name: string | null) => (name === null ? null : (step(name)?.spec?.produces ?? null));
  if (source.kind === 'met') {
    const own = step(source.step);
    const met = own ? metConditions(own) : [];
    return (
      <Body size="large" data-run-line="met" className="min-w-0 break-words">
        {met.map((c, i) => (
          <span key={c.name} data-run-condition={c.name}>
            {i > 0 && <span className="text-on-surface-variant"> · </span>}
            <span className="font-mono text-on-surface-variant">{c.name} </span>
            <Sentence text={c.message} />
          </span>
        ))}
      </Body>
    );
  }
  if (source.kind === 'sent') {
    const made = thing(source.made);
    return (
      <Body size="large" data-run-line="sent" className="min-w-0 break-words">
        {source.steps.map((name, i) => {
          const own = step(name);
          return (
            <span key={name}>
              {i > 0 && <span className="text-on-surface-variant">; </span>}
              <ToStep run={run.id} step={name} /> {own && <SentWords step={own} />}
            </span>
          );
        })}
        {made !== null && <span className="text-on-surface-variant">. Made the {made}</span>}
      </Body>
    );
  }
  if (source.kind === 'made') {
    const condition = source.route === null ? undefined : step(source.route);
    const route = condition === undefined ? null : routeGiven(condition);
    return (
      <Body size="large" data-run-line="made" className="min-w-0 break-words">
        Made the {thing(source.step)}
        {route !== null && (
          <span className="text-on-surface-variant">
            . <span className="font-mono">{source.route}</span> routed <span className="font-mono">{route}</span>
          </span>
        )}
      </Body>
    );
  }
  return (
    <Body size="large" data-run-line="nothing" className="text-on-surface-variant">
      Handed nothing on.
    </Body>
  );
}

/** The line of a run that has not succeeded: where it stands, or that it ended. */
function Stands({ run }: { run: RunDetail }) {
  const result = resultOf(resultStepsOf(run));
  const end = runEndOf(run);
  if (end === 'calledOff')
    return (
      <Body size="large" data-run-line="stands" data-result-ended={end}>
        <span className={cn('font-medium', ink[ENDED.cancelled.hue])}>{ENDED.cancelled.word}</span> before its last steps gave.
      </Body>
    );
  if (end !== null && result.kind === 'stands' && result.why !== 'failed')
    return (
      <Body size="large" data-run-line="stands" data-result-ended={end}>
        The run ended before its last steps gave.
      </Body>
    );
  if (result.kind === 'gave')
    return (
      <Body size="large" data-run-line="stands">
        Its last steps gave; the run has not ended.
      </Body>
    );
  const { words, hue } = run.on === 'parts' ? { words: JOINING, hue: 'grey' as const } : STANDS[result.why];
  return (
    <Body size="large" data-run-line="stands" data-result-stands={result.why}>
      Where it stands: <span className={cn('font-medium', ink[hue])}>{words}</span>
      {result.step === null ? (
        ', nothing left to run.'
      ) : (
        <>
          {', '}
          <ToStep run={run.id} step={result.step} />.
        </>
      )}
    </Body>
  );
}

/** The result of the run `run`, said once. */
export function RunLine({ run }: { run: RunDetail }) {
  return runSucceeded(run) ? <Settled run={run} /> : <Stands run={run} />;
}
