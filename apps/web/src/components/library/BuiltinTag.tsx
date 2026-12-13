import { Package } from 'lucide-react';
import { Body } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { cn } from '@/lib/utils';
import { definitionLink, workflowLink } from '@/lib/factoryAddress';
import { RouteLink } from '../agent/AgentParts';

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
    className: cn(
      'inline-flex items-center gap-1 border border-outline-variant px-2 py-0.5 leading-none font-medium whitespace-nowrap text-on-surface-variant hover:border-on-surface-variant',
      focusRing(),
      className,
    ),
  };
  const words = (
    <>
      <Package aria-hidden className="size-3 shrink-0" />
      <Body size="small" component="span" className="leading-none font-medium">
        Built in
      </Body>
    </>
  );
  return kind === 'workflow' ? (
    <RouteLink {...workflowLink({}, 'builtin', name)} {...props}>
      {words}
    </RouteLink>
  ) : (
    <RouteLink {...definitionLink(kind, 'builtin', name, {})} {...props}>
      {words}
    </RouteLink>
  );
}
