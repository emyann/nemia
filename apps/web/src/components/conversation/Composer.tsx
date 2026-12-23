/**
 * The composer of a conversation of the board: a field that grows with what is written, Enter sends and Shift+Enter makes a new line,
 * the two hints under it, and one button on its right. What it invites (`placeholder`), what a reader is told it is (`label`) and
 * whether it takes anything at all (`off`) are its caller's — a family part knows no conversation's vocabulary, the two buttons' labels
 * included. It holds what is written itself and empties the field the moment it is sent, unless `onSend` answers a promise: then the field
 * holds the words, read only and with the focus, and its button waits, until the promise settles; it empties once it is fulfilled and
 * keeps the words, to change or send again, where it is rejected. A caller whose send answers no promise and may be refused puts the words
 * back by drawing the composer afresh on `start`.
 *
 * Where a `stop` is given the button is it, which ends the turn and leaves the session open, and the field stays live, so Enter still
 * sends the next words; where there is none it is the send. Its data marks are under the prefix `marks` names (`mark`).
 *
 * While the stop is `pending` its button shows the look's wait and takes no second press.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowUpIcon } from 'lucide-react';
import { CutField, CutIconPress } from '@/components/look';
import { mark } from '@/lib/conversation';

/** How far the composer's two corners and its button are cut, in pixels. */
const COMPOSER_CUT = 10;

/** What the stop's button shows: a square of the button's ink, the kit's icon slot drawing it at its own size. */
const StopGlyph = ({ className }: { size?: number; className?: string }) => (
  <span aria-hidden="true" className={`size-3 bg-current ${className ?? ''}`} />
);

/** A key the hints name. */
const Key = ({ children }: { children: string }) => (
  <span className="inline-grid h-5.5 min-w-5.5 place-items-center border border-outline-variant px-1.5 font-mono text-body-small text-on-surface-variant">
    {children}
  </span>
);

type Props = {
  marks: string;
  /** What the field holds to begin with: words a caller puts there to be sent, or ones its send refused, put back to be sent again. */
  start?: string;
  /** The field takes focus once, when it is drawn. */
  focus?: boolean;
  label: string;
  placeholder: string;
  off: boolean;
  sendLabel: string;
  /** Sends the words; a promise it answers holds them in the field until it settles. */
  onSend: (text: string) => void | Promise<unknown>;
  /** The stop: its label, its press, and `pending` while its write is out, when the button shows it and takes no press. */
  stop?: { label: string; press: () => void; pending?: boolean };
};

/** The field, its button, and the hints: `onSend` takes what was written once there is something in it, `stop` ends the turn. */
export function Composer({ marks, start = '', label, placeholder, off, sendLabel, onSend, stop, focus = false }: Props) {
  const [text, setText] = useState(start);
  const [out, setOut] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focus) field.current?.focus();
  }, [focus]);
  const form = useRef<HTMLFormElement>(null);
  const ready = text.trim() !== '' && !off;
  const stops = stop !== undefined;
  return (
    <form
      ref={form}
      {...mark(marks, 'composer', off ? 'off' : 'open')}
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || out) return;
        const sent = onSend(text);
        if (!(sent instanceof Promise)) {
          setText('');
          return;
        }
        setOut(true);
        sent.then(
          () => {
            setOut(false);
            setText('');
          },
          () => setOut(false),
        );
      }}
    >
      <CutField size={COMPOSER_CUT} ground={off ? 'bg-surface-container' : 'bg-surface-container-high'}>
        <div className="flex min-h-13 items-end gap-2.5 py-1.5 pr-1.5 pl-3.5">
          <textarea
            ref={field}
            aria-label={label}
            value={text}
            disabled={off}
            readOnly={out}
            rows={1}
            placeholder={placeholder}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                form.current?.requestSubmit();
              }
            }}
            className="field-sizing-content max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2 text-body-medium text-on-surface outline-none placeholder:text-on-surface-variant disabled:cursor-not-allowed"
          />
          <CutIconPress
            cut={COMPOSER_CUT}
            type={stops ? 'button' : 'submit'}
            {...mark(marks, 'button', stops ? 'stop' : 'send')}
            label={stop?.label ?? sendLabel}
            icon={stops ? StopGlyph : ArrowUpIcon}
            isDisabled={!stops && !ready}
            pending={stops ? stop.pending : out}
            onPress={stop?.press}
          />
        </div>
      </CutField>
      <div className="flex items-center gap-2 text-body-small text-on-surface-variant">
        <Key>Enter</Key>
        <span>sends</span>
        <Key>Shift</Key>
        <span>+</span>
        <Key>Enter</Key>
        <span>a new line</span>
      </div>
    </form>
  );
}
