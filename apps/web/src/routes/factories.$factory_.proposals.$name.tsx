import { createFileRoute, linkOptions } from '@tanstack/react-router';
import { ProposalCard } from '@/components/gate/ProposalCard';
import { factoryLevel, Trail } from '@/components/nav/Trail';
import { proposalQuery } from '@/lib/api/proposals';

/**
 * A factory's proposal, at /factories/$factory/proposals/$name: `$factory_` draws it on its own, not inside the factory's route,
 * which has no outlet for it. The address her message links a proposal by (`proposalLinkOf`), and the page the factory's proposals page
 * opens. It takes the frame's whole span, for the two columns of its diffs and its aside. The loader prefetches the proposal, which
 * never throws: a proposal that is not there says so in its part.
 */
export const Route = createFileRoute('/factories/$factory_/proposals/$name')({
  staticData: { frame: 'wide' },
  loader: ({ context, params }) => context.queryClient.prefetchQuery(proposalQuery(params.factory, params.name)),
  component: ProposalPage,
});

/** The proposal, as its own part draws it (`ProposalCard`), under where it is: its factory, its proposals, and itself. */
function ProposalPage() {
  const { factory, name } = Route.useParams();
  return (
    <article data-proposal-page={name} className="flex flex-col gap-6">
      <Trail
        levels={[
          ...factoryLevel(factory),
          { name: 'Proposals', to: linkOptions({ to: '/factories/$factory/proposals', params: { factory } }) },
          { name },
        ]}
      />
      <ProposalCard factory={factory} name={name} />
    </article>
  );
}
