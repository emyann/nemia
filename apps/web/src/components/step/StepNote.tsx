import { Body } from '@/components/ui/ds';

/** What the CLI's `ls` prints beside a step's status, under its chip: the try or round it is on, or the one due; nothing for none. */
export function StepNote({ note }: { note: string | null }) {
  if (!note) return null;
  return (
    <Body size="small" colorRole="on-surface-variant" data-note className="font-mono leading-snug">
      {note}
    </Body>
  );
}
