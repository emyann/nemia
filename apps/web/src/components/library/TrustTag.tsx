import type { CatalogTrust } from 'objects';
import { RankTag } from '@/components/look';
import { rankOn } from '@/lib/rank';

/** What a trust label means, on hover: it is the person's word, and an install is the same at every level. */
const MEANING = 'Your trust label. Installs work the same.';

/**
 * A catalog's trust label (official, trusted or unreviewed), drawn by its rank, the most trusted the most ink: the one writer of these
 * words, drawn on the catalogs, on a catalog's page and beside every skill installed from one. It carries no meaning colour, since trust is
 * none of the four meanings.
 * @param props.trust The label.
 * @param props.meaning What the label means, on hover; the person's own word where left out.
 */
export function TrustTag({ trust, meaning = MEANING }: { trust: CatalogTrust; meaning?: string }) {
  return (
    <RankTag {...rankOn('trust', trust)} data-trust={trust} title={meaning}>
      {trust}
    </RankTag>
  );
}
