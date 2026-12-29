/**
 * Decline on a proposal, which grows where it stands into a short form: why, which may be left empty, then Decline. The api's refusal is
 * said in the form, which keeps the words; who draws it holds whether it is open, since the form folds once the api has answered.
 */
import { useState } from 'react';
import { DECLINE_WORDS_MOST } from 'objects';
import { CutPress, CutTextArea } from '@/components/look';
import { Refusal } from 'ui/parts';
import { Button, GrowSurface, GrowTrigger } from 'ui/ds';

/** The form in the grown surface: the words, empty each time it opens, Cancel and Decline. */
function DeclineForm({
  declining,
  isDisabled,
  refused,
  onDecline,
}: {
  declining: boolean;
  isDisabled: boolean;
  refused: Error | null;
  onDecline: (message?: string) => void;
}) {
  const [words, setWords] = useState('');
  return (
    <form
      aria-label="Decline the proposal"
      data-proposal-decline-form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isDisabled && !declining) onDecline(words.trim() === '' ? undefined : words.trim());
      }}
    >
      <CutTextArea
        label="Why (optional)"
        value={words}
        onChange={setWords}
        maxLength={DECLINE_WORDS_MOST}
        isReadOnly={declining}
        data-proposal-decline-why
      />
      {refused && <Refusal error={refused} not="Not declined" />}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="outlined" slot="close" isDisabled={declining}>
          Cancel
        </Button>
        <CutPress type="submit" pending={declining} isDisabled={isDisabled} data-proposal-decline-send>
          Decline
        </CutPress>
      </div>
    </form>
  );
}

/**
 * Decline, and the form it grows into.
 * @param props.isOpen Whether the form is open.
 * @param props.onOpenChange Told when the person opens it or puts it away; never while the decline is out.
 * @param props.declining Whether the decline is out.
 * @param props.isDisabled Whether any judgement is out, so none is asked beside it.
 * @param props.refused Why the api refused the last decline; null where it did not.
 * @param props.onDecline Asks for the decline, with the words where there are some.
 */
export function DeclineProposal({
  isOpen,
  onOpenChange,
  declining,
  isDisabled,
  refused,
  onDecline,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  declining: boolean;
  isDisabled: boolean;
  refused: Error | null;
  onDecline: (message?: string) => void;
}) {
  return (
    <GrowTrigger
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!declining) onOpenChange(open);
      }}
    >
      <Button variant="outlined" data-proposal-decline isDisabled={isDisabled}>
        Decline
      </Button>
      <GrowSurface head="title" title="Decline" className="w-96">
        <DeclineForm declining={declining} isDisabled={isDisabled} refused={refused} onDecline={onDecline} />
      </GrowSurface>
    </GrowTrigger>
  );
}
