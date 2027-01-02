/**
 * The one message of Nemia's chat that is hers alone to draw: the one this browser kept because the api would not take it. Everything
 * else said in her chat is the family's (`conversation/Said`), from which this takes the line that says who said it and when (`Who`).
 */
import { useState } from 'react';
import { Button } from 'ui/ds';
import { CutTag } from 'ui/parts';
import { PendingButton, FormField } from '@/components/look';
import { Who } from '@/components/conversation/Said';
import { container, ink } from 'ui/facts/meaning';
import type { ChatKept } from '@/lib/chatOutbox';

/**
 * The message this browser kept because the api did not take it: its tag and its line in the failure's colour, and the three things the
 * person may do with it — send it again, change its words, throw it away. Its line is the api's own words where the api refused it, and
 * the board having lost the daemon where nothing answered. While it is `sending` again that press waits and the other two are off. It is
 * drawn as theirs, at the right, as every message of theirs is.
 */
export function ChatKeptMessage({
  kept,
  sending,
  onAgain,
  onEdit,
  onDiscard,
}: {
  kept: ChatKept;
  sending: boolean;
  onAgain: () => void;
  onEdit: (text: string) => void;
  onDiscard: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div data-chat-kept className="flex max-w-[94%] flex-col items-end gap-1.5 self-end">
      <Who who="You" at={kept.at}>
        <CutTag>
          <span data-chat-tag="kept" className={`inline-flex items-center px-2 py-0.5 text-label-small uppercase ${container.failure}`}>
            Not sent
          </span>
        </CutTag>
      </Who>
      {draft === null ? (
        <div data-chat-bubble="kept" className="px-3.5 py-2.5 text-body-medium text-on-surface ring-1 ring-failure ring-inset">
          {kept.text}
        </div>
      ) : (
        <FormField label="Change the message" hideLabel area="medium" value={draft} onChange={setDraft} className="w-full" />
      )}
      <span data-chat-kept-why={kept.refused === undefined ? 'lost' : 'refused'} className={`text-body-small ${ink.failure}`}>
        {kept.refused ?? 'The board lost the daemon. Nothing reached her.'}
      </span>
      <div className="flex flex-wrap justify-end gap-2">
        {draft === null ? (
          <>
            <PendingButton pending={sending} variant="tonal" size="xsmall" onPress={onAgain}>
              Send again
            </PendingButton>
            <Button variant="outlined" size="xsmall" isDisabled={sending} onPress={() => setDraft(kept.text)}>
              Edit
            </Button>
            <Button variant="outlined" size="xsmall" isDisabled={sending} onPress={onDiscard}>
              Discard
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="tonal"
              size="xsmall"
              onPress={() => {
                onEdit(draft);
                setDraft(null);
              }}
            >
              Keep the change
            </Button>
            <Button variant="outlined" size="xsmall" onPress={() => setDraft(null)}>
              Leave it
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
