import { ExternalLink } from 'lucide-react';
import { DOCS_PAGES } from '@/lib/docs';

/** What the guide lists: each idea's docs link, and the one concept sentence the guide keeps (a hire's). */
const IDEAS: readonly { key: keyof typeof DOCS_PAGES; link: string; line?: string }[] = [
  { key: 'workflow', link: 'Workflows' },
  { key: 'agent', link: 'Agents' },
  { key: 'hire', link: 'Hires', line: 'A hire is the agent chosen to do a step.' },
];

/** The short guide an empty factory is given: a link to the docs page of a workflow, an agent and a hire, and what a hire is. */
export function FactoryGuide() {
  return (
    <section data-factory-guide aria-labelledby="factory-guide" className="flex flex-col gap-4">
      <h2 id="factory-guide" className="m-0 text-title-medium text-on-surface">
        Inside a factory
      </h2>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {IDEAS.map((idea) => (
          <li key={idea.key} data-guide={idea.key} className="flex flex-col gap-1">
            {idea.line !== undefined && <p className="m-0 text-body-medium text-on-surface-variant">{idea.line}</p>}
            <a
              href={DOCS_PAGES[idea.key]}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex w-fit items-center gap-1 text-body-medium text-primary underline underline-offset-2"
            >
              {idea.link}
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
