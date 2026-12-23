/**
 * A step that failed past a loop, offered its work sent back to that loop or its check run again (`SendBackRow`): a row of the Decide
 * section, beside the answer's and the raise's.
 */
import { useState } from 'react';
import { askedSaid, type Answer } from '../../lib/asks';
import { OFFERS } from '../../lib/words';
import { Refusal, useAsk, useSendBack } from './Ask';
import { AskedRow } from './Questions';
import { Sentence } from '../run/RunLine';
import { Body, Button, TextField } from '@/components/ui/ds';
import { Pending } from '@/components/look';

/**
 * Why the step failed, whole, its addresses links; a box for what to fix; and the two ways on: `Send back`, the CLI's `refresh --base
 * --message`, and `Check again`, its `retry --recheck`. With nothing written the work goes back with the failure's own words, since the
 * loop's session has to be told something where its base merges cleanly. The api's refusal of either shows below, verbatim; once one is
 * taken, what the tick does with it. Narrow, the words wrap and the buttons stack.
 */
export function SendBackRow({ runId, offer }: { runId: string; offer: Extract<Answer, { case: 'send-back' }> }) {
  const words = OFFERS['send-back'];
  const [message, setMessage] = useState('');
  const back = useSendBack(runId, offer.loop);
  const again = useAsk(runId, offer.step, () => setMessage(''));
  const pending = back.isPending || again.isPending;
  const error = back.error ?? again.error;

  if (back.isSuccess) return <AskedRow step={offer.step} said={words.asked} />;
  if (again.isSuccess) return <AskedRow step={offer.step} said={askedSaid(again.data)} />;

  return (
    <Body
      size="medium"
      component="li"
      data-offer={offer.case}
      data-kind={offer.kind}
      data-step={offer.step}
      className="@container space-y-2 border border-yours bg-surface-container-low p-3 [--md3-field-notch:var(--md-sys-color-surface-container-low)]"
    >
      <p>
        <strong>{offer.step}</strong> {words.said}
      </p>
      <Body size="small" data-whole className="font-mono whitespace-pre-wrap break-words">
        <Sentence text={offer.said} />
      </Body>
      <form
        aria-label={words.form(offer.step)}
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          again.reset();
          back.mutate(message.trim() === '' ? offer.said : message);
        }}
      >
        <TextField label={words.field()} multiline value={message} onChange={setMessage} placeholder={words.placeholder} />
        <div className="flex flex-col gap-2 @sm:flex-row">
          <Button icon={back.isPending ? Pending : undefined} variant="outlined" type="submit" isDisabled={pending}>
            {back.isPending ? 'Asking…' : words.button}
          </Button>
          <Button
            icon={again.isPending ? Pending : undefined}
            variant="text"
            isDisabled={pending}
            onPress={() => {
              back.reset();
              again.mutate({ mode: 'recheck' });
            }}
          >
            {again.isPending ? 'Asking…' : words.again}
          </Button>
        </div>
      </form>
      {error && <Refusal error={error} />}
    </Body>
  );
}
