import { decidedWords, type Decided } from 'objects';
import { cn } from '../ds/utils.ts';
import { Body } from '../ds/index.ts';

/** The longest name drawn whole: one longer keeps its first and last characters and gives way in its middle. */
const NAME_MOST = 24;

/** A user's name as the line draws it: whole, or cut in its middle. */
const nameDrawn = (name: string) => (name.length > NAME_MOST ? `${name.slice(0, 14)}…${name.slice(-8)}` : name);

/**
 * Whose decision an answer was, as the one who answered said, in objects' own words (`decidedWords`): `own decision`, `on ann's word`, or
 * `decision not said` where the record holds no statement. Words alone, drawn beside the name of who answered (`Actor`), and only
 * there: a hold or a cancel answers nothing. A long name is cut in its middle, whole on hover and to a screen reader.
 * @param props.decided What the one who answered said; undefined where they did not say.
 * @param props.className What the caller adds to the line.
 */
export function Decision({ decided, className }: { decided: Decided | undefined; className?: string }) {
  const words = decided === undefined ? `decision ${decidedWords(decided)}` : decidedWords(decided);
  const drawn = decided?.how === 'relayed' ? decidedWords({ how: 'relayed', of: nameDrawn(decided.of) }) : words;
  const isCut = drawn !== words;
  return (
    <Body
      size="small"
      component="span"
      colorRole="on-surface-variant"
      data-decided={decided?.how ?? 'unsaid'}
      title={isCut ? words : undefined}
      className={cn('min-w-0 wrap-anywhere', isCut && 'relative', className)}
    >
      {isCut && <span className="sr-only select-none">{words}</span>}
      <span aria-hidden={isCut || undefined}>{drawn}</span>
    </Body>
  );
}
