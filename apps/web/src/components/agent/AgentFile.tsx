import { Title } from 'ui/ds';
import { FileView } from '@/components/look';
import { Glyph } from 'ui/parts';
import type { AgentListing } from '@/lib/api/agents';
import { agentFileKeys } from '@/lib/fileKeys';
import { Markdown } from 'ui/parts';

/**
 * An agent's file in the board's one reader (`FileView`): the keys it sets, then its instructions, or the file as written.
 * @param props.agent The agent as the board reads it.
 * @param props.keyForm The step's form, whose key lines say what a key means; none yet while it is read.
 */
export function AgentFile({ agent, keyForm }: { agent: AgentListing; keyForm: Parameters<typeof agentFileKeys>[1] }) {
  return (
    <FileView
      glyph={<Glyph name="agents" size={20} />}
      name={agent.file.split('/').at(-1) ?? agent.file}
      kind="agent"
      about={[agent.file]}
      content={{
        form: 'markdown',
        source: agent.source,
        keys: agentFileKeys(agent, keyForm),
        read: <Instructions body={agent.body} />,
      }}
    />
  );
}

/**
 * What a file says after its keys, drawn as markdown under its heading; nothing for a file that says nothing there.
 * @param props.body The text, as its file writes it.
 */
export function Instructions({ body }: { body: string }) {
  if (body.trim() === '') return null;
  return (
    <section aria-label="Instructions" className="space-y-2">
      <Title size="small" component="h3">
        Instructions
      </Title>
      <Markdown>{body}</Markdown>
    </section>
  );
}
