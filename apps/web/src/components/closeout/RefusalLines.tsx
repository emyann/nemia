import { Body } from 'ui/ds';
import { Markdown } from 'ui/parts';

/**
 * What was refused, a line each, edged as a failure: a text in markdown, led by the key or the node it is about where `about` names one.
 */
export function RefusalLines({ lines }: { lines: readonly { about: string | null; message: string }[] }) {
  if (lines.length === 0) return null;
  return (
    <ul data-view-says className="m-0 flex list-none flex-col gap-1 p-0">
      {lines.map(({ about, message }) => (
        <li key={`${about}:${message}`} className="min-w-0 border-l-2 border-failure pl-2">
          <Body component="div" size="small" colorRole="on-surface">
            <Markdown className="wrap-anywhere">{about === null ? message : `\`${about}\`: ${message}`}</Markdown>
          </Body>
        </li>
      ))}
    </ul>
  );
}
