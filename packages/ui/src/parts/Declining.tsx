/** The box a person writes a no in, unfolded where the file is answered. What moves is its caller's to say. */
'use client';

import { Button, TextField } from '../ds/index.ts';

/**
 * The words of a no, in a box: Decline gives them, once there are some.
 * @param props.path The file declined.
 * @param props.words The words so far.
 * @param props.onWords Hears each change of them.
 * @param props.onSay Hears that they are given.
 * @param props.onCancel Hears that they are left.
 */
export function Declining({
  path,
  words,
  onWords,
  onSay,
  onCancel,
}: {
  path: string;
  words: string;
  onWords: (words: string) => void;
  onSay: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      aria-label={`Decline ${path}`}
      className="space-y-3 pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (words.trim()) onSay();
      }}
    >
      <TextField aria-label="What is wrong" multiline value={words} onChange={onWords} supportingText="Its next try is told it." />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="tonal" isDisabled={!words.trim()}>
          Decline
        </Button>
        <Button variant="outlined" onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
