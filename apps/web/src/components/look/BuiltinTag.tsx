import { Package } from 'lucide-react';
import { definitionLink, workflowLink } from '@/lib/factoryAddress';
import { LinkedTag } from './LinkedTag';

/** What a builtin tag links to: a kind of definition Nemia comes with, and its name. */
type Builtin = { kind: 'workflow' | 'agent' | 'skill'; name: string };

/**
 * The "Built in" tag of a definition Nemia comes with, drawn where a factory's list shows it beside the person's own: a linked tag, in the
 * look of a factory's, whose address is the definition's page in the Library. Where a card's stretched link lies under it, raise it with
 * `relative z-10`.
 * @param props.kind Which kind of definition it is: a workflow, an agent or a skill.
 * @param props.name The definition's name.
 * @param props.className Classes for the link.
 */
export function BuiltinTag({ kind, name, className }: Builtin & { className?: string }) {
  const props = {
    'data-builtin-tag': true,
    'aria-label': `Built in: ${name}, in the Library`,
    title: 'This comes with Nemia. Open it in the Library.',
    glyph: Package,
    word: 'Built in',
    className,
  };
  return kind === 'workflow' ? (
    <LinkedTag {...workflowLink({}, 'builtin', name)} {...props} />
  ) : (
    <LinkedTag {...definitionLink(kind, 'builtin', name, {})} {...props} />
  );
}
