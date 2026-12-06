import type { CatalogTrust } from 'objects';
import { Tag } from '@/components/ui/ds';

/** What a trust label means, on hover: it is the person's word, and an install is the same at every level. */
const MEANING = 'Your label for this catalog. Installing a skill works the same whatever the label.';

/**
 * A catalog's trust label (official, trusted or unreviewed) in ink: the one writer of these words, drawn on the catalogs, on a catalog's
 * page and beside every skill installed from one. It carries no meaning colour, since trust is none of the four meanings.
 * @param props.trust The label.
 */
export function TrustTag({ trust }: { trust: CatalogTrust }) {
  return (
    <Tag variant="outlined" data-trust={trust} title={MEANING}>
      {trust}
    </Tag>
  );
}
