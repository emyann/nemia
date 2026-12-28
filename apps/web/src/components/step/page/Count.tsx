import { RollingCount } from '@/components/look';
import { Body } from '@/components/ui/ds';

/** A count in a hairline box, mono, for a tab's label, which rolls when it changes. */
export function Count({ n }: { n: number }) {
  return (
    <Body size="small" component="span" data-count className="ms-1.5 border border-outline-variant px-1 font-mono">
      <RollingCount value={n} />
    </Body>
  );
}
