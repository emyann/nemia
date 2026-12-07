/**
 * The parts the Workflows page's cards and a workflow's own page share: where a workflow is read from, your workflows' folder, why
 * one has no builder, and what either page says of a place it lists no workflows in.
 */
import type { ReactNode } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { storeQuery } from '../../lib/api/store.ts';
import { type WorkflowRow } from '../../lib/api/workflows.ts';
import { fromWord, type ListPlace } from '../../lib/factories';
import { repoName } from '../../lib/factory';
import { container } from '../../lib/meaning';

/** Where a workflow is read from, read in `factory` (`fromWord`): the user library, this repository's, or the factory's. */
export function FromBadge({ from, factory }: { from: WorkflowRow['from']; factory?: string }) {
  return (
    <span
      className={`px-2 py-0.5 text-body-small leading-none font-medium ${
        from === 'user' ? container.grey : 'bg-surface-container-highest text-on-surface-variant'
      }`}
    >
      {fromWord(from, factory)}
    </span>
  );
}

/** Your workflows' folder, as the api answers it (`storeQuery`). */
export function YoursFolder() {
  const { data: store } = useSuspenseQuery(storeQuery);
  return <code className="font-mono text-body-small">{store.workflows}/</code>;
}

/**
 * What a page says where the address's place lists no workflows (`ListPlace`): for a factory on several repositories, that it reads on
 * one, each a link `onRepo` draws by its folder's name; for one refused, why; and after either, `back`, the way out. Nothing for a place
 * that lists.
 */
export function Unplaced({
  where,
  onRepo,
  back,
}: {
  where: ListPlace;
  onRepo: (repo: string, name: string) => ReactNode;
  back: ReactNode;
}) {
  if (where.kind === 'pick')
    return (
      <p data-pick-repo={where.factory} className="text-body-medium text-on-surface-variant">
        The factory <span className="font-mono">{where.factory}</span> works on {where.repos.length} repositories, and its workflows are
        read on one:{' '}
        {where.repos.map((repo, at) => (
          <span key={repo} title={repo}>
            {at > 0 && ', '}
            {onRepo(repo, repoName(repo))}
          </span>
        ))}
        . {back}.
      </p>
    );
  if (where.kind === 'refused')
    return (
      <p data-unplaced={where.factory} className="text-body-medium text-yours">
        {where.why} {back}.
      </p>
    );
  return null;
}
