import { useId } from 'react';
import { Body } from 'ui/ds';
import { Markdown } from 'ui/parts';
import { FormField } from '@/components/look';
import { draftAnswerOf, standWord, viewStandOf, type DraftCheck, type ViewKey } from '@/lib/viewCheck';

/** What a box that holds nothing shows once it has the focus: a view at its smallest. */
const EMPTY = '{ "root": "root", "elements": { "root": { "type": "Stack", "props": {}, "children": ["field:…"] } } }';

/**
 * A view of a closeout or of a gate, written as JSON: its box, the file it is saved as (`hint`), what else names that file, whose view an
 * edit changes too (`shared`), then what Nemia's check says of it (`viewStandOf`): a word, and each refusal under it, the last answer's
 * kept while the next is on its way, one about another key led by that key. `check` is the dry run of the whole draft, null while none is
 * asked, and `step` the step whose view it is, null for an agent's.
 */
export function ViewBox({
  label,
  hint,
  viewKey,
  value,
  onChange,
  check,
  step,
  shared = [],
}: {
  label: string;
  hint: string;
  viewKey: ViewKey;
  value: string;
  onChange: (text: string) => void;
  check: DraftCheck | null;
  step: string | null;
  shared?: readonly string[];
}) {
  const says = useId();
  const saved = useId();
  const stand =
    check === null
      ? null
      : viewStandOf({ key: viewKey, written: value.trim() !== '', answer: draftAnswerOf(check.answer, step), fresh: check.fresh });
  const refused = stand?.word === 'refused';
  return (
    <div data-view-box={viewKey} data-stand={stand?.word} className="flex min-w-0 flex-col gap-1">
      <FormField
        label={label}
        area="medium"
        mono
        value={value}
        placeholder={EMPTY}
        onChange={onChange}
        isInvalid={refused}
        aria-describedby={saved}
        aria-details={says}
      />
      <Body component="p" size="small" id={saved} data-view-file className="m-0 wrap-anywhere text-on-surface-variant">
        {hint}
      </Body>
      {shared.length > 0 && (
        <Body component="p" size="small" data-view-shared className="m-0 wrap-anywhere text-yours">
          Shared with {shared.join(', ')}: an edit here changes it for all.
        </Body>
      )}
      <div id={says} className="flex min-w-0 flex-col gap-1">
        <Body component="p" size="small" role="status" className={refused ? 'm-0 text-failure' : 'm-0 text-on-surface-variant'}>
          {stand === null ? '' : standWord(stand)}
        </Body>
        {stand !== null && stand.says.length > 0 && (
          <ul data-view-says className="m-0 flex list-none flex-col gap-1 p-0">
            {stand.says.map(({ key, message }) => (
              <li key={`${key}:${message}`} className="min-w-0 border-l-2 border-failure pl-2">
                <Body component="div" size="small" colorRole="on-surface">
                  <Markdown className="wrap-anywhere">{key === null || key === viewKey ? message : `\`${key}\`: ${message}`}</Markdown>
                </Body>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
