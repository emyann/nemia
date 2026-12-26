/**
 * What a step got, in its part: a line per source in the one order (`GOT_ORDER`) — you, each step that handed it something, named by
 * its packet as the graph names it, each check, each run it was handed, the run's own sections, and its agent with its skills — each
 * folded to its line, opening to what it said.
 */
import type { RunDetail } from '@/lib/runView';
import type { StepPartModel } from '@/lib/stepPart';
import { stepAnchor } from '@/lib/asks';
import { RouteLink } from '../../agent/AgentParts';
import { Markdown } from '../../markdown/Markdown';
import { LINK } from '../Facts';
import { packetWords } from '../PacketChip';
import { Fold } from './Fold';
import { Body, Label } from '@/components/ui/ds';

/** One line of what the step got. */
type GotLine = Exclude<StepPartModel['got'], 'none'>[number];

/** A packet as its chip says it: the giver's name, and how many fields and files it carried. */
type Packet = NonNullable<Extract<GotLine, { from: 'step' }>['packet']>;

/** A packet's chip, as the graph's edge names it: its label, then its fields and files. */
function PacketChip({ packet }: { packet: Packet }) {
  return (
    <Body size="small" component="span" data-packet={packet.label} className="border border-outline-variant px-1.5 py-0.5 font-mono">
      {packetWords(packet)}
    </Body>
  );
}

/** Texts, each as the markdown it is. */
const Texts = ({ texts }: { texts: readonly string[] }) => (
  <>
    {texts.map((text, i) => (
      <Markdown key={i}>{text}</Markdown>
    ))}
  </>
);

/** Who a line is from, as its fold's title says it. */
function titleOf(line: GotLine) {
  switch (line.from) {
    case 'you':
      return 'From you';
    case 'step':
      return `From ${line.step}`;
    case 'check':
      return line.step === null ? 'From a check' : `From the check of ${line.step}`;
    case 'other-run':
      return `From the run ${line.run}`;
    case 'run':
      return 'From the run';
    case 'agent':
      return line.agent === null ? 'From its agent' : `From its agent, ${line.agent}`;
  }
}

/**
 * What a line holds, opened.
 * @param props.run The run.
 * @param props.line The line.
 */
export function GotSaid({ run, line }: { run: RunDetail; line: GotLine }) {
  switch (line.from) {
    case 'you':
    case 'run':
    case 'check':
      return <Texts texts={line.texts} />;
    case 'step':
      return (
        <>
          <RouteLink to="/runs/$runId" params={{ runId: run.id }} hash={stepAnchor(line.step)} className={LINK}>
            What {line.step} gave
          </RouteLink>
          <Texts texts={line.texts} />
        </>
      );
    case 'other-run':
      return (
        <>
          <Body size="small" colorRole="on-surface-variant">
            asked: {line.asked}
            {line.how && ` · handed ${line.how}`}
          </Body>
          <Markdown>{line.body}</Markdown>
        </>
      );
    case 'agent':
      return (
        <>
          {line.skills.length > 0 && (
            <Body size="small" className="font-mono">
              skills: {line.skills.join(', ')}
            </Body>
          )}
          {line.text && <Markdown>{line.text}</Markdown>}
        </>
      );
  }
}

/** What the step got, a fold a source, in `GOT_ORDER`. */
export function PartGot({ run, got }: { run: RunDetail; got: readonly GotLine[] }) {
  return (
    <section data-part-got aria-label="What it got" className="min-w-0 space-y-1">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        Got
      </Label>
      <ul className="space-y-0.5">
        {got.map((line, i) => (
          <li key={i} data-got={line.from} className="min-w-0">
            <Fold
              name={`got-${line.from}`}
              title={
                <span className="inline-flex flex-wrap items-center gap-2 normal-case">
                  {titleOf(line)}
                  {line.from === 'step' && line.packet && <PacketChip packet={line.packet} />}
                </span>
              }
            >
              <GotSaid run={run} line={line} />
            </Fold>
          </li>
        ))}
      </ul>
    </section>
  );
}
