import type { DecideCommand } from '../../lib/api/decision.ts';
import { Body } from 'ui/ds';
import { CopyText } from 'ui/parts';

/** A command's words, then its label, the command and the control that copies it. */
export function CommandLine({ command: c }: { command: DecideCommand }) {
  return (
    <>
      {c.said && (
        <Body size="small" colorRole="on-surface-variant">
          {c.said.replace(`:  ${c.command}`, '')}
        </Body>
      )}
      <div className="flex items-center gap-2">
        <Body size="small" component="span" colorRole="on-surface-variant" className="w-16 shrink-0">
          {c.label}
        </Body>
        <CopyText text={c.command} of="command" boxed="line" />
      </div>
    </>
  );
}
