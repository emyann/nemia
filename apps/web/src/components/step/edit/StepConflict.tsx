import { useState } from 'react';
import { DiffLines } from '@/components/look';
import { Body, Button } from '@/components/ui/ds';
import type { DiffRow } from '../../../../contracts/diff-rows.contract.ts';

/**
 * The note a conflict leaves: the workflow changed since the file was read, nothing was written and the text typed is kept. Compare
 * draws the file as it is now against the text typed; Take theirs puts the file as it is now in place of the text.
 * @param props.rows The lines that turn the file as it is now into the text typed; none until the file as it is now is read.
 * @param props.onTake Takes the file as it is now.
 */
export function StepConflict({ rows, onTake }: { rows: readonly DiffRow[] | null; onTake: () => void }) {
  const [comparing, setComparing] = useState(false);
  return (
    <section role="status" data-step-conflict className="min-w-0 space-y-2 border-l-2 border-failure bg-surface-container px-3 py-2">
      <Body size="medium" component="p">
        Changed since you opened it. Nothing written; your text is kept.
      </Body>
      <div className="flex flex-wrap gap-2">
        <Button variant="outlined" size="small" isDisabled={rows === null} onPress={() => setComparing((was) => !was)}>
          {comparing ? 'Hide' : 'Compare'}
        </Button>
        <Button variant="outlined" size="small" isDisabled={rows === null} onPress={onTake}>
          Take theirs
        </Button>
      </div>
      {comparing && rows !== null && (
        <div data-compare className="max-h-80 overflow-auto border border-outline-variant">
          <DiffLines rows={rows} />
        </div>
      )}
    </section>
  );
}
