import type { ReactNode } from 'react';
import { Body } from '@/components/ui/ds';

/** Label and value, one per row. A value that is not set reads as a dash. */
export function Facts({ rows }: { rows: Array<[label: string, value: ReactNode]> }) {
  return (
    <Body size="medium" component="div" className="contents">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
        {rows.map(([label, value]) => (
          <div key={label} data-fact={label} className="contents">
            <dt className="text-on-surface-variant">{label}</dt>
            <dd className="min-w-0 break-words">{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </Body>
  );
}
