/**
 * Whose decision an answer is, said beside the press that gives it: the person's own unless they say otherwise, which is drawn as one quiet
 * link, `For someone else`. Pressed, it opens a field for the name of who decided (`useWhose` holds it), and the press's line says
 * `on ann's word`, or asks whose decision it is, which the press waits for; closed, the decision is their own again. Whether the one named
 * may be the caller is the api's to refuse.
 */
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { X } from 'lucide-react';
import { Body, IconButton, Pressable } from 'ui/ds';
import { Decision, Moving, MovingGroup, TEXT_LINK } from 'ui/parts';
import { CutTextField } from './CutTextField';
import { decidedSaid, userTyped } from '@/lib/decidedSaid';
import { cn } from '@/lib/utils';

/** Whose decision the answer is, as the person has said so far: the name they typed, null while it is their own, and what is sent of it. */
export function useWhose() {
  const [typed, setTyped] = useState<string | null>(null);
  return {
    typed,
    onTyped: setTyped,
    decided: decidedSaid(typed === null ? 'mine' : 'theirs', typed === null ? null : userTyped(typed)),
  };
}

/** What `useWhose` holds. */
export type WhoseHeld = ReturnType<typeof useWhose>;

/**
 * The link, the field it opens and what the press's line says, as the children of the row the press stands in, which wraps: the field
 * takes a line of its own under it.
 * @param props.whose What the person has said (`useWhose`).
 * @param props.isOffered Whether there is an answer to say it of.
 * @param props.isDisabled Whether the answer is out, so nothing of it changes.
 */
export function WhoseDecision({
  whose: { typed, onTyped, decided },
  isOffered = true,
  isDisabled = false,
}: {
  whose: WhoseHeld;
  isOffered?: boolean;
  isDisabled?: boolean;
}) {
  const row = useRef<HTMLSpanElement>(null);
  const close = () => {
    flushSync(() => onTyped(null));
    row.current?.querySelector('button')?.focus();
  };
  const invalid = typed !== null && typed.trim() !== '' && decided === null;
  return (
    <MovingGroup>
      {isOffered && (
        <Moving key="says" as="span" moved="card" data-whose={decided?.how ?? 'waits'} className="inline-flex min-w-0">
          <span ref={row} className="inline-flex min-w-0">
            {typed === null ? (
              <Pressable isDisabled={isDisabled} onPress={() => onTyped('')} className={cn(TEXT_LINK, 'underline')}>
                <Body size="small" component="span">
                  For someone else
                </Body>
              </Pressable>
            ) : decided === null ? (
              <Body size="small" component="span" colorRole="on-surface-variant">
                Whose decision?
              </Body>
            ) : (
              <Decision decided={decided} />
            )}
          </span>
        </Moving>
      )}
      {isOffered && typed !== null && (
        <Moving key="name" moved="row" className="min-w-0 basis-full">
          <div className="flex max-w-80 items-start gap-1 pr-1">
            <CutTextField
              label="Their user name"
              value={typed}
              onChange={onTyped}
              isDisabled={isDisabled}
              isInvalid={invalid}
              {...(invalid ? { description: 'Not a user name' } : {})}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- the person's own press opens the field, to type in it
              autoFocus
              autoComplete="off"
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault();
              }}
              className="min-w-0 flex-1"
            />
            <IconButton
              size="small"
              variant="standard"
              icon={X}
              aria-label="My own decision"
              isDisabled={isDisabled}
              onPress={close}
              className="mt-7.25"
            />
          </div>
        </Moving>
      )}
    </MovingGroup>
  );
}
