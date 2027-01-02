import { Link as AriaLink } from 'react-aria-components';
import { byHandWords, type ConditionByHand } from 'objects';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Tag } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { firstSentence } from '@/lib/failedCheck';
import type { Hue } from 'ui/facts/meaning';
import { unlinked } from '@/lib/waitLine';
import type { WaitLine, WaitTone } from '../../../contracts/wait-line.contract.ts';
import { CopyText } from 'ui/parts';
import { MeaningTag } from './MeaningTag';
import { TEXT_LINK } from 'ui/parts';

/** The hue of each tone a written condition's tag takes: undecided and met at rest, since nothing of ours runs for either, and refused. */
const HUES: Record<Exclude<WaitTone, 'unwritten'>, Hue> = { undecided: 'sage', good: 'sage', bad: 'failure' };

/** How a word of the line is cut where it has no room, its whole text its title. */
const CUT = 'min-w-0 truncate';

/**
 * The condition's state: its word as the writer gave it, in the tone of its status; an outlined tag while nothing is written.
 * @param props.line The condition, as its line reads it (`waitLineOf`).
 */
export function ConditionTag({ line }: { line: WaitLine }) {
  if (line.tag === null || line.tone === null) return null;
  return line.tone === 'unwritten' ? (
    <Tag data-condition-tag={line.tag} data-tone={line.tone} variant="outlined" className="shrink-0">
      {line.tag}
    </Tag>
  ) : (
    <MeaningTag
      data-condition-tag={line.tag}
      data-tone={line.tone}
      hue={HUES[line.tone]}
      title={line.tag}
      className="min-w-0 shrink *:truncate"
    >
      {line.tag}
    </MeaningTag>
  );
}

/**
 * What the condition is about: the link that opens it, its text alone where it has none or the line is `still`; nothing without either.
 * @param props.line The condition, as its line reads it (`waitLineOf`).
 * @param props.still Whether the line holds nothing to press.
 */
export function ConditionSubject({ line, still = false }: { line: WaitLine; still?: boolean }) {
  if (line.link === null || still)
    return line.subject === null ? null : (
      <Body size="small" component="span" data-condition-subject title={line.subject} className={CUT}>
        {line.subject}
      </Body>
    );
  const words = line.subject ?? 'open';
  return (
    <AriaLink
      href={line.link}
      target="_blank"
      rel="noreferrer noopener"
      data-condition-subject
      aria-label={`${words}, opens in a new tab`}
      className={cn(TEXT_LINK, 'inline-flex min-w-0 items-baseline gap-0.5')}
    >
      <Body size="small" component="span" className={CUT}>
        {words}
      </Body>
      <Body size="small" component="span" aria-hidden="true">
        ↗
      </Body>
    </AriaLink>
  );
}

/** The first sentence of a message whose writer gave no state: beside the line, or under it where it has no room, cut. */
function Brief({ said, still }: { said: string; still: boolean }) {
  return (
    <Body
      size="small"
      component="span"
      colorRole="on-surface-variant"
      data-condition-brief
      title={still ? undefined : said}
      className={cn('min-w-0 truncate', still ? 'flex-1 basis-24' : 'basis-full @md:flex-1 @md:basis-0')}
    >
      {said}
    </Body>
  );
}

/**
 * A condition a step waits on: its name, its state as a tag and what it is about as a link, on one line at every width, the name cut
 * first; beside them the first sentence of its message where the writer gave no state of its own, and under them where it is narrow. A
 * chevron opens the whole message, whose own link at its end is left to the line. Where the condition is offered to be written by hand,
 * why ends its first line (hover says what mends it) and the command to copy stands under it. The disclosure alone moves, from its press.
 * @param props.line The condition, as its line reads it (`waitLineOf`).
 * @param props.byHand The offer to write it by hand, or null where none is made.
 * @param props.still Whether the line holds nothing to press, for a tooltip: no link, no chevron and no command.
 */
export function ConditionLine({
  line,
  byHand = null,
  still = false,
  className,
}: {
  line: WaitLine;
  byHand?: ConditionByHand | null;
  still?: boolean;
  className?: string;
}) {
  const whole = line.message === null ? null : unlinked(line.message, line.link);
  const offer = still ? null : byHand;
  const brief = line.coded ? null : firstSentence(whole);
  const head = (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
      <span data-condition-head className="flex max-w-full min-w-0 items-center gap-x-2">
        <Body
          size="medium"
          component="span"
          data-condition-name
          title={line.name}
          style={{ minWidth: `${Math.min(4, line.name.length)}ch` }}
          className="shrink-[99] truncate font-mono font-medium"
        >
          {line.name}
        </Body>
        <ConditionTag line={line} />
        <ConditionSubject line={line} still={still} />
      </span>
      {brief && <Brief said={brief} still={still} />}
      {offer && (
        <Body size="small" component="span" title={offer.message} className="min-w-0 basis-full break-words @md:basis-auto">
          {byHandWords(offer)}
        </Body>
      )}
    </div>
  );
  return (
    <div data-waits-on={line.name} className={cn('@container w-full min-w-0 text-left text-on-surface', className)}>
      {still || !whole ? (
        head
      ) : (
        <Disclosure>
          <div className="flex min-w-0 items-start gap-1">
            {head}
            <DisclosureTrigger className="-my-0.5 min-h-7 w-auto shrink-0 gap-0 px-0.5 py-0">
              <span className="sr-only">What {line.name} says</span>
            </DisclosureTrigger>
          </div>
          <DisclosurePanel isUnstyled>
            <Body
              size="small"
              component="p"
              colorRole="on-surface-variant"
              data-condition-message={line.name}
              className="m-0 pt-1 whitespace-pre-line [overflow-wrap:anywhere]"
            >
              {whole}
            </Body>
          </DisclosurePanel>
        </Disclosure>
      )}
      {offer && (
        <div data-condition-by-hand={offer.reason} className="min-w-0 pt-1 pr-2">
          <CopyText text={offer.command} of="command" wrap />
        </div>
      )}
    </div>
  );
}
