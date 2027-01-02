/**
 * One field a definition change touches, drawn wherever the change is read: on the proposal's page (`ProposalDiff`) and at a gate that
 * lists the change before anyone answers (`Changes`). Its path with its counts is a fold; its lines are diffed with a few lines of
 * context (`fieldChanges`) and drawn by the look's `DiffLines`, and a list of tools is read as a set, its lines a press away.
 */
'use client';

import { useState } from 'react';
import type { ChangeVerb, FieldChange } from 'objects';
import { fieldLines } from 'objects';
import { DiffCount, DiffLines } from './Diff.tsx';
import { HiddenText } from './HiddenText.tsx';
import { Body, Button, Disclosure, DisclosurePanel, DisclosureTrigger } from '../ds/index.ts';
import { markedRows } from '../facts/diffRows.ts';

/** The words over a set: how many tools entered, how many left, how many stayed. */
const setWords = (set: NonNullable<FieldChange['set']>) => `${set.entered.length} in, ${set.left.length} out, ${set.kept} kept`;

/**
 * What an object's diff says where it has no field to draw.
 * @param verb What the change does to the object.
 */
export const emptyWords = (verb: ChangeVerb) =>
  verb === 'create' ? 'It is new: every field is added.' : verb === 'delete' ? 'It is removed: every field goes.' : 'No field differs.';

/**
 * One field's diff: its path with its counts as a fold; a list of tools as a set, its lines a press away.
 * @param props.field The field, as `fieldChanges` gives it.
 * @param props.id The id a page's contents list jumps to; none where nothing jumps to it.
 */
export function FieldDiff({ field, id }: { field: FieldChange; id?: string }) {
  const [lines, setLines] = useState(false);
  const set = field.set;
  const counts = fieldLines(field);
  return (
    <section id={id} data-diff-field={field.path} className="scroll-mt-4 border-t border-outline-variant">
      <Disclosure defaultExpanded>
        <DisclosureTrigger className="min-h-9 px-3" trailing={<DiffCount added={counts.added} removed={counts.removed} />}>
          <Body size="small" component="span" className="font-mono break-all">
            <HiddenText text={field.path} />
          </Body>
        </DisclosureTrigger>
        <DisclosurePanel isUnstyled>
          {set && (
            <Body
              size="small"
              colorRole="on-surface-variant"
              component="div"
              className="flex items-center justify-between gap-2 border-t border-outline-variant px-3 py-1"
            >
              <span data-diff-set>{setWords(set)}</span>
              <Button variant="text" size="xsmall" onPress={() => setLines(!lines)}>
                {lines ? 'Hide lines' : 'Show lines'}
              </Button>
            </Body>
          )}
          {set && !lines ? <DiffLines rows={set.rows} numbered={false} /> : <DiffLines rows={markedRows(field.lines)} />}
        </DisclosurePanel>
      </Disclosure>
    </section>
  );
}
