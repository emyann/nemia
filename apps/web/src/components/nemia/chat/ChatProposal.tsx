/**
 * A proposal her message links to (`/factories/<factory>/proposals/<name>`, read by `proposalLinkOf`), drawn under her words as the
 * proposal page's own part (`ProposalCard`) in its chat form: three lines of its title, each object folded, Approve and Decline, and a
 * link to the whole diff. Read live, never a copy, so an approval made on its page reads here on the next read. The board sends no
 * session token, so a click is the person's. Her words above it are hers.
 */
import { ProposalCard } from '@/components/gate/ProposalCard';

/**
 * The proposal `name` of the factory `factory`, in her frame at the width of her asks.
 * @param props.factory The factory's name.
 * @param props.name The proposal's name.
 */
export function ChatProposal({ factory, name }: { factory: string; name: string }) {
  return (
    <div data-chat-proposal={name} data-factory={factory} className="flex max-w-[94%] min-w-0 flex-col gap-2">
      <ProposalCard factory={factory} name={name} form="chat" />
    </div>
  );
}
